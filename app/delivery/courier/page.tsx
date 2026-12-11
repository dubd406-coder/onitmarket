import Link from "next/link";
import { redirect } from "next/navigation";
import {
  getCurrentUser,
  getServiceSupabase,
} from "@/lib/supabase-server";
import {
  LEG_STATUS_LABELS,
  ORDER_STATUS_LABELS,
  PAYOUT_STATUS_LABELS,
  type DeliveryLeg,
  type DeliveryOrder,
  type DeliveryPayout,
} from "@/lib/delivery-types";
import { formatPrice, courierDeliveryEarningsCents } from "@/lib/delivery-pricing";
import DeliveryCourierLegActions from "@/components/DeliveryCourierLegActions";
import DeliveryBecomeCourierButton from "@/components/DeliveryBecomeCourierButton";
import DeliveryOnboardingButton from "@/components/DeliveryOnboardingButton";
import DeliveryPayoutReleaseButton from "@/components/DeliveryPayoutReleaseButton";

export const dynamic = "force-dynamic";

/**
 * Courier dashboard — available (unclaimed) delivery legs to claim
 * or bid on, your active deliveries, and your payouts.
 *
 * Available legs are listed highest offer first: the customer sets
 * the delivery fee for each leg, and you can take it at the offered
 * amount or bid lower to win it. Your earnings on each leg are
 * shown in dollars.
 */
export default async function CourierPage({
  searchParams,
}: {
  searchParams: Promise<{ onboarding?: string }>;
}) {
  const { onboarding } = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect("/auth/sign-up?role=courier");

  const service = getServiceSupabase();
  if (!service) {
    return (
      <section className="section white">
        <div className="wrap">
          <h2>Deliver for OnIt Express</h2>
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
          <h2>Deliver for OnIt Express</h2>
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
  const { data: profile } = await service!
    .from("profiles")
    .select("role, roles, stripe_onboarding_complete")
    .eq("id", user.id)
    .single();
  const profileRow = profile as {
    role?: string;
    roles?: string[];
    stripe_onboarding_complete?: boolean;
  } | null;
  const isCourier =
    profileRow?.roles?.includes("courier") || profileRow?.role === "courier";
  const payoutsReady = Boolean(profileRow?.stripe_onboarding_complete);

  // Available legs: pending, and the order is paid (placed or later).
  // Highest offer first — the best-paying jobs are at the top.
  const { data: availableLegs } = await service!
    .from("delivery_legs")
    .select("*, partner:delivery_partners(*), order:delivery_orders(*)")
    .eq("status", "pending")
    .order("offered_fee_cents", { ascending: false })
    .order("created_at", { ascending: true })
    .limit(20);
  const available = (
    (availableLegs as unknown as (DeliveryLeg & { order: DeliveryOrder })[] | null) ?? []
  ).filter((leg) =>
    ["placed", "accepted", "preparing", "ready"].includes(leg.order?.status)
  );

  // Open bids on the available legs (lowest per leg + my bid, if any).
  const availableIds = available.map((leg) => leg.id);
  const lowestBidByLeg = new Map<string, number>();
  const myBidByLeg = new Map<string, number>();
  if (availableIds.length > 0) {
    const { data: bids } = await service!
      .from("delivery_leg_bids")
      .select("leg_id, courier_id, bid_cents")
      .in("leg_id", availableIds)
      .eq("status", "open")
      .order("bid_cents", { ascending: true });
    for (const bid of ((bids as { leg_id: string; courier_id: string; bid_cents: number }[] | null) ?? [])) {
      if (!lowestBidByLeg.has(bid.leg_id)) {
        lowestBidByLeg.set(bid.leg_id, bid.bid_cents);
      }
      // Bids arrive lowest-first, so the first of mine is my lowest.
      if (bid.courier_id === user.id && !myBidByLeg.has(bid.leg_id)) {
        myBidByLeg.set(bid.leg_id, bid.bid_cents);
      }
    }
  }

  // My active deliveries.
  const { data: myLegs } = await service!
    .from("delivery_legs")
    .select("*, partner:delivery_partners(*), order:delivery_orders(*)")
    .eq("courier_id", user.id)
    .in("status", ["assigned", "picked_up"])
    .order("created_at", { ascending: true });
  const mine = (myLegs as unknown as (DeliveryLeg & { order: DeliveryOrder })[] | null) ?? [];

  // My payouts (courier = their share of the agreed delivery
  // amount per delivered leg).
  const { data: payouts } = await service!
    .from("delivery_payouts")
    .select("*")
    .eq("recipient_id", user.id)
    .eq("role", "courier")
    .order("created_at", { ascending: false });
  const myPayouts = (payouts as unknown as DeliveryPayout[] | null) ?? [];
  const owedCents = myPayouts
    .filter((p) => p.status === "owed")
    .reduce((sum, p) => sum + p.amount_cents, 0);

  return (
    <section className="section white">
      <div className="wrap">
        <h2>Courier dashboard</h2>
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

        {!isCourier ? (
          <div className="card" style={{ maxWidth: 560 }}>
            <h3>Become a courier</h3>
            <p className="muted">
              Claim delivery legs near you, pick up from the place, drop
              off at the customer, and earn the delivery amount shown on
              each leg — customers set the offer, from $10 up, and you
              can take it or bid lower to win it — bidding is open for
              15 minutes after an order is placed, and accepting at the
              offered amount works anytime. If nobody bites, you can
              also offer up and ask for more — the customer decides.
              You&apos;ll need to
              set up payouts (Stripe Connect) so the money can reach
              your bank account.
            </p>
            <DeliveryBecomeCourierButton />
          </div>
        ) : (
          <>
            <div className="detail" style={{ marginTop: 16 }}>
              <div>
                <h3>Available deliveries</h3>
                {available.length === 0 ? (
                  <div className="card">
                    <p className="muted">
                      No deliveries waiting right now. New legs show up
                      here as soon as a paid order is ready for pickup.
                    </p>
                  </div>
                ) : (
                  <div style={{ display: "grid", gap: 12 }}>
                    {available.map((leg) => {
                      const offered = leg.offered_fee_cents ?? leg.fee_cents;
                      const lowestBid = lowestBidByLeg.get(leg.id) ?? null;
                      const myBid = myBidByLeg.get(leg.id) ?? null;
                      return (
                      <article key={leg.id} className="card">
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            gap: 12,
                            flexWrap: "wrap",
                          }}
                        >
                          <div>
                            <strong>{leg.partner?.name ?? "A place"}</strong>
                            <div className="muted" style={{ fontSize: 13 }}>
                              {[leg.partner?.address, leg.partner?.city]
                                .filter(Boolean)
                                .join(", ")}
                              {" · "}
                              Order #{leg.order_id.slice(0, 8)} ·{" "}
                              {leg.order
                                ? ORDER_STATUS_LABELS[leg.order.status]
                                : ""}
                            </div>
                            <div style={{ marginTop: 6 }}>
                              <span className="pill">
                                Offer {formatPrice(offered)} · you&apos;d earn{" "}
                                {formatPrice(courierDeliveryEarningsCents(offered))}
                              </span>{" "}
                              <span className="pill muted">
                                {LEG_STATUS_LABELS[leg.status]}
                              </span>
                              {lowestBid !== null && (
                                <span className="pill">
                                  Lowest bid so far: {formatPrice(lowestBid)}
                                </span>
                              )}
                              {myBid !== null && (
                                <span className="pill">
                                  Your bid: {formatPrice(myBid)}
                                </span>
                              )}
                            </div>
                          </div>
                          <DeliveryCourierLegActions
                            legId={leg.id}
                            status={leg.status}
                            offeredFeeCents={offered}
                            earningsCents={courierDeliveryEarningsCents(offered)}
                            lowestBidCents={lowestBid}
                          />
                        </div>
                      </article>
                      );
                    })}
                  </div>
                )}

                <h3 style={{ marginTop: 24 }}>My active deliveries</h3>
                {mine.length === 0 ? (
                  <p className="muted">You haven&apos;t claimed a delivery yet.</p>
                ) : (
                  <div style={{ display: "grid", gap: 12 }}>
                    {mine.map((leg) => {
                      const agreed =
                        leg.agreed_fee_cents ??
                        leg.offered_fee_cents ??
                        leg.fee_cents;
                      return (
                      <article key={leg.id} className="card">
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            gap: 12,
                            flexWrap: "wrap",
                          }}
                        >
                          <div>
                            <strong>{leg.partner?.name ?? "A place"}</strong>
                            <div className="muted" style={{ fontSize: 13 }}>
                              Order #{leg.order_id.slice(0, 8)} ·{" "}
                              {leg.order?.delivery_address?.line1 ?? ""}{" "}
                              {leg.order?.delivery_address?.city ?? ""}
                            </div>
                            <div style={{ marginTop: 6 }}>
                              <span className="pill">
                                {LEG_STATUS_LABELS[leg.status]}
                              </span>{" "}
                              <span className="pill">
                                You&apos;ll earn{" "}
                                {formatPrice(courierDeliveryEarningsCents(agreed))}
                              </span>
                            </div>
                          </div>
                          <DeliveryCourierLegActions legId={leg.id} status={leg.status} />
                        </div>
                      </article>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <div className="card">
                  <h3>Payouts</h3>
                  <p>
                    Owed to you: <strong>{formatPrice(owedCents)}</strong>
                  </p>
                  <p className="muted" style={{ fontSize: 13 }}>
                    Your earnings on each delivery are shown on the leg.
                    Payouts are recorded when you mark a delivery
                    delivered.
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
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
