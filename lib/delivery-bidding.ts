import type { SupabaseClient } from "@supabase/supabase-js";
import { getStripe } from "./stripe";

/**
 * Courier bidding (server only — uses the service role + Stripe).
 *
 * How a leg gets a courier:
 *   * Accept — a courier claims the leg at the customer's offered
 *     fee, instantly (see /api/delivery/legs/[id]/claim). agreed = offered.
 *   * Bid lower — a courier commits to run it for less than the
 *     offered fee (see /api/delivery/legs/[id]/bid). Bidding is
 *     open for 15 minutes from when the order was placed
 *     (delivery_orders.created_at — the order row is created at
 *     checkout and flips to "placed" when payment confirms, so
 *     the window starts at checkout). Bids placed in the window
 *     sit open while the place prepares the order; when the order
 *     becomes ready, the lowest open bid wins the leg. If the
 *     order is already ready, a bid wins immediately. After the
 *     window no new bids are taken, but Accept at the offered fee
 *     still works anytime the leg is pending.
 *   * Either way the leg is assigned at most once: the assign
 *     update only succeeds while the leg is still "pending", so two
 *     couriers (or a claim and a bid) can't take the same leg.
 *
 * When a leg is won below the offered fee, the customer is charged
 * the offered fee at checkout, so the difference is refunded to
 * them with a Stripe partial refund (idempotent by leg). The
 * courier's payout is their share of the leg's TOTAL on the
 * delivery — the AGREED amount plus any tip (see
 * lib/delivery-pricing.ts; tipping isn't built yet, so the tip is
 * 0 for now). Dollar amounts only, everywhere.
 */

export interface BiddableLeg {
  id: string;
  order_id: string;
  status: string;
  fee_cents: number;
  offered_fee_cents: number | null;
  agreed_fee_cents: number | null;
  refund_cents: number | null;
  /** Tip for this delivery (0 until tipping is built). */
  tip_cents?: number | null;
}

/** Courier bidding window: 15 minutes from order placement
    (Derrick's rule, Dec 11, 2026). Accepting at the offered fee
    is not window-limited. */
export const COURIER_BID_WINDOW_MINUTES = 15;
export const COURIER_BID_WINDOW_MS = COURIER_BID_WINDOW_MINUTES * 60 * 1000;

/** When bidding closes for an order placed at `orderCreatedAt`
    (delivery_orders.created_at). Null when the timestamp is
    missing/unparseable — callers treat that as closed. */
export function courierBidWindowEndsAt(
  orderCreatedAt: string | null | undefined
): Date | null {
  if (!orderCreatedAt) return null;
  const start = new Date(orderCreatedAt).getTime();
  if (!Number.isFinite(start)) return null;
  return new Date(start + COURIER_BID_WINDOW_MS);
}

export function isCourierBiddingOpen(
  orderCreatedAt: string | null | undefined,
  now: Date = new Date()
): boolean {
  const ends = courierBidWindowEndsAt(orderCreatedAt);
  return ends !== null && now < ends;
}

/** The fee the customer offered for this leg (what they were charged). */
export function offeredFeeOf(leg: BiddableLeg): number {
  return leg.offered_fee_cents ?? leg.fee_cents;
}

/**
 * Assign a pending leg to one courier at one agreed amount.
 * Atomic: the update only lands while the leg is still pending.
 * Marks the winning bid (if any) "won" and every other open bid
 * on the leg "lost". Refunds the customer the difference when the
 * agreed amount is below the offered fee.
 */
export async function assignLegToBidder(
  service: SupabaseClient,
  leg: BiddableLeg,
  courierId: string,
  agreedCents: number,
  winningBidId?: string | null
): Promise<{ assigned: boolean }> {
  const offered = offeredFeeOf(leg);
  const { data: assigned, error } = await service
    .from("delivery_legs")
    .update({
      courier_id: courierId,
      status: "assigned",
      agreed_fee_cents: agreedCents,
    })
    .eq("id", leg.id)
    .eq("status", "pending")
    .select("id")
    .limit(1);
  if (error || !assigned || assigned.length === 0) {
    return { assigned: false };
  }

  if (winningBidId) {
    await service
      .from("delivery_leg_bids")
      .update({ status: "won" })
      .eq("id", winningBidId);
  }
  await service
    .from("delivery_leg_bids")
    .update({ status: "lost" })
    .eq("leg_id", leg.id)
    .eq("status", "open")
    .neq("id", winningBidId ?? "");

  if (agreedCents < offered) {
    await refundDeliveryDifference(service, {
      ...leg,
      agreed_fee_cents: agreedCents,
    });
  }
  return { assigned: true };
}

/** Assign a pending leg to its lowest open bid, if it has one. */
export async function assignLegToLowestBidder(
  service: SupabaseClient,
  leg: BiddableLeg
): Promise<{ assigned: boolean }> {
  const { data: bids } = await service
    .from("delivery_leg_bids")
    .select("id, courier_id, bid_cents")
    .eq("leg_id", leg.id)
    .eq("status", "open")
    .order("bid_cents", { ascending: true })
    .order("created_at", { ascending: true })
    .limit(1);
  const lowest = ((bids as { id: string; courier_id: string; bid_cents: number }[] | null) ?? [])[0];
  if (!lowest) return { assigned: false };
  return assignLegToBidder(service, leg, lowest.courier_id, lowest.bid_cents, lowest.id);
}

/**
 * When an order becomes ready, every still-pending leg with open
 * bids goes to its lowest bidder. Best-effort: a leg that can't be
 * assigned (already claimed, no bids, refund trouble) is left
 * pending and logged — the order's ready status is never blocked
 * by bidding.
 */
export async function resolveBidsForOrder(
  service: SupabaseClient,
  orderId: string
): Promise<void> {
  const { data: legs } = await service
    .from("delivery_legs")
    .select("id, order_id, status, fee_cents, offered_fee_cents, agreed_fee_cents, refund_cents, tip_cents")
    .eq("order_id", orderId)
    .eq("status", "pending");
  for (const leg of ((legs as unknown as BiddableLeg[] | null) ?? [])) {
    try {
      await assignLegToLowestBidder(service, leg);
    } catch (err) {
      console.error(
        "[delivery bidding] couldn't resolve bids for leg",
        leg.id,
        err instanceof Error ? err.message : err
      );
    }
  }
}

/**
 * Refund the customer the difference between the offered fee and
 * the agreed fee for one leg. Idempotent: a leg already refunded
 * (refund_cents > 0) is never refunded twice, and the Stripe call
 * carries an idempotency key per leg. A failed refund is recorded
 * on the leg (refund_error) instead of failing silently — the leg
 * stays assigned and the courier still gets paid.
 */
export async function refundDeliveryDifference(
  service: SupabaseClient,
  leg: BiddableLeg
): Promise<{ ok: boolean }> {
  const offered = offeredFeeOf(leg);
  const agreed = leg.agreed_fee_cents ?? offered;
  const diff = offered - agreed;
  if (diff <= 0) return { ok: true };
  if ((leg.refund_cents ?? 0) > 0) return { ok: true };

  const stripe = getStripe();
  if (!stripe) {
    await service
      .from("delivery_legs")
      .update({ refund_error: "Stripe isn't connected yet — refund pending." })
      .eq("id", leg.id);
    console.error("[delivery bidding] refund skipped, Stripe not connected, leg", leg.id);
    return { ok: false };
  }

  const { data: order } = await service
    .from("delivery_orders")
    .select("stripe_payment_intent_id")
    .eq("id", leg.order_id)
    .single();
  const paymentIntentId = (
    order as { stripe_payment_intent_id?: string | null } | null
  )?.stripe_payment_intent_id;
  if (!paymentIntentId) {
    await service
      .from("delivery_legs")
      .update({ refund_error: "No payment to refund from." })
      .eq("id", leg.id);
    console.error("[delivery bidding] refund skipped, no payment intent, leg", leg.id);
    return { ok: false };
  }

  try {
    const refund = await stripe.refunds.create(
      {
        payment_intent: paymentIntentId,
        amount: diff,
        metadata: { leg_id: leg.id, order_id: leg.order_id },
      },
      { idempotencyKey: `onit-delivery-leg-refund-${leg.id}` }
    );
    await service
      .from("delivery_legs")
      .update({
        refund_cents: diff,
        stripe_refund_id: refund.id,
        refund_error: null,
      })
      .eq("id", leg.id);
    return { ok: true };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Couldn't refund the difference.";
    await service
      .from("delivery_legs")
      .update({ refund_error: message.slice(0, 500) })
      .eq("id", leg.id);
    console.error("[delivery bidding] refund failed for leg", leg.id, message);
    return { ok: false };
  }
}
