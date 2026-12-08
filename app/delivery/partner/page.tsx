import Link from "next/link";
import { redirect } from "next/navigation";
import {
  getCurrentUser,
  getServiceSupabase,
} from "@/lib/supabase-server";
import {
  ORDER_STATUS_LABELS,
  PAYOUT_STATUS_LABELS,
  type DeliveryOrder,
  type DeliveryPartner,
  type DeliveryPayout,
} from "@/lib/delivery-types";
import { formatPrice } from "@/lib/delivery-pricing";
import DeliveryPartnerOrderActions from "@/components/DeliveryPartnerOrderActions";
import DeliveryOnboardingButton from "@/components/DeliveryOnboardingButton";
import DeliveryPayoutReleaseButton from "@/components/DeliveryPayoutReleaseButton";

export const dynamic = "force-dynamic";

/** Partner dashboard — incoming orders, payouts owed, payouts setup. */
export default async function PartnerDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ onboarding?: string }>;
}) {
  const { onboarding } = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect("/auth/sign-up?role=partner");

  const service = getServiceSupabase();
  if (!service) {
    return (
      <section className="section white">
        <div className="wrap">
          <h2>Partner dashboard</h2>
          <p className="muted">
            Delivery is setting up — check back soon. Orders, courier
            work, and partner tools open once the delivery backend is
            connected.
          </p>
          <p>
            <a className="btn" href="/delivery">
              See example places →
            </a>
          </p>
        </div>
      </section>
    );
  }
  // The delivery tables don't exist until migration 010 is run —
  // show a setup notice instead of crashing or a 500.
  const { error: deliveryProbeError } = await service
    .from("delivery_partners")
    .select("id", { count: "exact", head: true })
    .limit(1);
  if (deliveryProbeError) {
    return (
      <section className="section white">
        <div className="wrap">
          <h2>Partner dashboard</h2>
          <p className="muted">
            Delivery is setting up — check back soon. Orders, courier
            work, and partner tools open once the delivery backend is
            connected.
          </p>
          <p>
            <a className="btn" href="/delivery">
              See example places →
            </a>
          </p>
        </div>
      </section>
    );
  }
  const { data: partners } = await service!
    .from("delivery_partners")
    .select("*, menu_items:delivery_menu_items(*)")
    .eq("owner_id", user.id)
    .order("created_at", { ascending: true });
  const myPartners = (partners as unknown as DeliveryPartner[] | null) ?? [];
  if (myPartners.length === 0) redirect("/delivery/partner/onboard");
  const partnerIds = myPartners.map((p) => p.id);

  // Incoming orders: orders that include an item from one of my places.
  const { data: orderItems } = await service!
    .from("delivery_order_items")
    .select("order_id, order:delivery_orders(*)")
    .in("partner_id", partnerIds);
  const orderMap = new Map<string, DeliveryOrder>();
  for (const row of (orderItems as unknown as { order_id: string; order: DeliveryOrder }[] | null) ?? []) {
    if (row.order) orderMap.set(row.order.id, row.order);
  }
  const orders = [...orderMap.values()].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );

  const { data: payouts } = await service!
    .from("delivery_payouts")
    .select("*")
    .eq("recipient_id", user.id)
    .eq("role", "partner")
    .order("created_at", { ascending: false });
  const myPayouts = (payouts as unknown as DeliveryPayout[] | null) ?? [];
  const owedCents = myPayouts
    .filter((p) => p.status === "owed")
    .reduce((sum, p) => sum + p.amount_cents, 0);

  const { data: profile } = await service!
    .from("profiles")
    .select("stripe_onboarding_complete")
    .eq("id", user.id)
    .single();
  const payoutsReady = Boolean(
    (profile as { stripe_onboarding_complete?: boolean } | null)
      ?.stripe_onboarding_complete
  );

  return (
    <section className="section white">
      <div className="wrap">
        <h2>Partner dashboard</h2>
        <p className="muted">
          {myPartners.map((p) => p.name).join(" · ")}
        </p>
        {onboarding === "complete" && (
          <p className="form-ok">Payouts are set up — you&apos;re ready to get paid.</p>
        )}
        {onboarding === "incomplete" && (
          <p className="form-error">
            Onboarding isn&apos;t finished yet — resume it below to finish setting up payouts.
          </p>
        )}
        {onboarding === "error" && (
          <p className="form-error">Something went wrong with payouts onboarding. Try again.</p>
        )}

        <div className="detail" style={{ marginTop: 16 }}>
          <div>
            <h3>Incoming orders</h3>
            {orders.length === 0 ? (
              <div className="card">
                <p className="muted">
                  No orders yet. When a customer orders from your place,
                  it shows up here — accept it, prepare it, and mark it
                  ready for the courier.
                </p>
                <Link className="btn small" href="/delivery/partner/menu">
                  Manage menu →
                </Link>
              </div>
            ) : (
              <div style={{ display: "grid", gap: 12 }}>
                {orders.map((order) => (
                  <article key={order.id} className="card">
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        gap: 12,
                        flexWrap: "wrap",
                      }}
                    >
                      <div>
                        <Link href={`/delivery/orders/${order.id}`} style={{ fontWeight: 800 }}>
                          Order #{order.id.slice(0, 8)}
                        </Link>
                        <div className="muted" style={{ fontSize: 13 }}>
                          {new Date(order.created_at).toLocaleString()} ·{" "}
                          {formatPrice(order.total_cents)} total
                        </div>
                        <div style={{ marginTop: 6 }}>
                          <span className="pill">
                            {ORDER_STATUS_LABELS[order.status]}
                          </span>
                        </div>
                      </div>
                      <DeliveryPartnerOrderActions
                        orderId={order.id}
                        status={order.status}
                      />
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>

          <div>
            <div className="card" style={{ marginBottom: 16 }}>
              <h3>Payouts</h3>
              <p>
                Owed to you: <strong>{formatPrice(owedCents)}</strong>
              </p>
              <p className="muted" style={{ fontSize: 13 }}>
                You keep the full menu price on every order. The delivery fee goes to
                the courier. Payouts are recorded when a delivery is
                completed.
              </p>
              {payoutsReady ? (
                <p className="form-ok">✓ Stripe payouts are set up.</p>
              ) : (
                <DeliveryOnboardingButton label="Set up payouts" />
              )}
              {myPayouts.length > 0 && (
                <div style={{ marginTop: 12 }}>
                  {myPayouts.slice(0, 10).map((payout) => (
                    <div key={payout.id} className="menu-row">
                      <div>
                        <strong>{formatPrice(payout.amount_cents)}</strong>
                        <p>
                          {PAYOUT_STATUS_LABELS[payout.status]} ·{" "}
                          {new Date(payout.created_at).toLocaleDateString()}
                        </p>
                      </div>
                      {payout.status === "owed" && payoutsReady && (
                        <DeliveryPayoutReleaseButton payoutId={payout.id} />
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="card">
              <h3>Your place</h3>
              {myPartners.map((p) => (
                <p key={p.id} style={{ fontSize: 14 }}>
                  <Link href={`/delivery/places/${p.id}`} style={{ fontWeight: 800 }}>
                    {p.name}
                  </Link>
                  <br />
                  <span className="muted">
                    {(p.menu_items?.length ?? 0)} menu items ·{" "}
                    {p.is_active ? "open for orders" : "paused"}
                  </span>
                </p>
              ))}
              <Link className="btn small" href="/delivery/partner/menu">
                Manage menu →
              </Link>{" "}
              <Link className="btn ghost small" href="/delivery/partner/onboard">
                Edit place
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
