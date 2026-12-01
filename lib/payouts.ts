import { getStripe, isStripeConfigured } from "@/lib/stripe";
import { getServiceSupabase } from "@/lib/supabase-server";

/**
 * Server-only payout helpers — ONIT Market's "fastest payouts" rule
 * (Phase 2b). Imported only by API routes, never by client code.
 *
 * THE PAYOUT RULE
 * People often sell because they're in a pinch and need the money
 * NOW, not after days or weeks on hold. So:
 * - A TRUSTED seller — Stripe Connect onboarding complete AND at
 *   least one completed deal — is paid as soon as the order ships
 *   with tracking (carrier + tracking number) and the buyer's
 *   confirmed mailing address. On shipment, not on delivery.
 * - A NEW or UNVERIFIED seller's payout stays HELD until that first
 *   deal is completed (marked delivered, then completed) — that hold
 *   is the fraud protection. Completing the deal releases it.
 * - Either way the platform fee (PLATFORM_FEE_PERCENT, 6%) is taken
 *   as before; the seller receives the rest (seller_amount_cents).
 *
 * HOW IT WORKS (Stripe Connect)
 * Sellers' Connect accounts use MANUAL payouts. Accounts v2 has no
 * payout-schedule field, so /api/stripe/onboarding sets it with the
 * v1 accounts update right after creating the v2 account
 * (settings.payouts.schedule.interval = 'manual' — the v1 update
 * accepts it for v2 accounts, verified Dec 1 2026). With automatic
 * payouts Stripe would send the money on its own schedule; manual
 * means the platform decides exactly when funds move — on shipment
 * for trusted sellers, on completion for everyone else. The payout
 * itself is a standard Stripe payout to the seller's bank (usually
 * ~2 business days to arrive).
 *
 * INSTANT PAYOUTS (optional faster lane, not implemented): Stripe
 * offers instant payouts to an eligible seller's debit card for
 * about 1% of the payout amount, arriving in ~30 minutes. To offer
 * it, pass { method: "instant" } to stripe.payouts.create below
 * (and check the account's capabilities first). The standard payout
 * stays the default — instant is an opt-in extra, not the norm.
 */

export type PayoutStatus = "held" | "released" | "paid" | "failed";

/** Minimal shape of the profile rows releasePayout needs. */
export interface PayoutSellerProfile {
  id: string;
  stripe_account_id?: string | null;
  stripe_onboarding_complete?: boolean;
  completed_deals_count?: number | null;
}

/**
 * A seller is TRUSTED when Stripe onboarding is complete (they are
 * a verified seller) AND they have completed at least one
 * successful deal. One clearly-named check, used everywhere the
 * payout rule is applied.
 */
export function isTrustedSeller(
  profile: PayoutSellerProfile | null | undefined
): boolean {
  return Boolean(
    profile?.stripe_onboarding_complete &&
      (profile.completed_deals_count ?? 0) >= 1
  );
}

export interface ReleasePayoutResult {
  ok: boolean;
  /** The order's payout status after this call. */
  payoutStatus: PayoutStatus;
  /** Stripe payout id when one was created. */
  payoutId?: string | null;
  /** Machine-readable reason when nothing was paid out. */
  reason?: "not_configured" | "not_trusted" | "not_shipped" | "already_released" | "failed" | "no_account" | "no_order";
  /** Plain-words explanation, safe to show the seller. */
  message: string;
}

type ReleaseOrder = {
  id: string;
  status: string;
  seller_id: string;
  seller_amount_cents: number;
  currency: string;
  tracking_carrier: string | null;
  tracking_number: string | null;
  payout_status: string;
};

/**
 * Release the seller's payout for an order, if the payout rule
 * allows it right now. Safe to call repeatedly: a payout is only
 * ever created when payout_status is still 'held', and the final
 * update only lands if it is still 'held' (so two calls racing
 * each other can't pay twice). The Stripe call also carries an
 * idempotency key built from the order id, so a retry of the same
 * release never creates a second payout at Stripe.
 *
 * Returns a structured result — never throws for an expected
 * outcome (not trusted, not shipped, Stripe not connected). Only
 * an unexpected database failure throws.
 */
export async function releasePayout(
  orderId: string
): Promise<ReleasePayoutResult> {
  const service = getServiceSupabase();
  if (!service) {
    return {
      ok: false,
      payoutStatus: "held",
      reason: "not_configured",
      message: "Supabase isn't connected yet.",
    };
  }

  const { data: orderRow } = await service
    .from("orders")
    .select(
      "id, status, seller_id, seller_amount_cents, currency, tracking_carrier, tracking_number, payout_status"
    )
    .eq("id", orderId)
    .single();
  const order = (orderRow as unknown as ReleaseOrder | null) ?? null;
  if (!order) {
    return {
      ok: false,
      payoutStatus: "held",
      reason: "no_order",
      message: "Order not found.",
    };
  }

  // Never pay out twice for the same order.
  if (order.payout_status !== "held") {
    return {
      ok: false,
      payoutStatus: order.payout_status as PayoutStatus,
      reason: "already_released",
      message:
        order.payout_status === "released"
          ? "Payout already released — funds on the way to the seller's bank."
          : order.payout_status === "paid"
            ? "Payout already paid to the seller's bank."
            : "Payout was already handled for this order.",
    };
  }

  // Payouts only move on shipment (trusted sellers) or completion
  // (everyone else) — never before the item is on its way or the
  // deal is done.
  if (order.status !== "shipped" && order.status !== "completed") {
    return {
      ok: false,
      payoutStatus: "held",
      reason: "not_shipped",
      message:
        "Payout stays held until the item ships with tracking, or the order is completed.",
    };
  }
  if (order.status === "shipped" && !order.tracking_number) {
    return {
      ok: false,
      payoutStatus: "held",
      reason: "not_shipped",
      message:
        "Add tracking for the shipment first — the payout releases once the item is on its way.",
    };
  }

  const { data: profileRow } = await service
    .from("profiles")
    .select(
      "id, stripe_account_id, stripe_onboarding_complete, completed_deals_count"
    )
    .eq("id", order.seller_id)
    .single();
  const profile = (profileRow as unknown as PayoutSellerProfile | null) ?? null;
  const sellerAccountId = profile?.stripe_account_id;
  if (!sellerAccountId) {
    return {
      ok: false,
      payoutStatus: "held",
      reason: "no_account",
      message: "The seller hasn't set up Stripe payments yet.",
    };
  }

  // The trust check applies to shipment: a seller is only paid on
  // shipment once they are trusted (verified + a completed deal
  // behind them). A COMPLETED order is different — the deal is
  // done, so the first-deal hold has served its purpose and the
  // payout releases for this order even if the counter hasn't
  // caught up (e.g. orders completed before this feature existed).
  if (order.status === "shipped" && !isTrustedSeller(profile)) {
    return {
      ok: false,
      payoutStatus: "held",
      reason: "not_trusted",
      message:
        "Payout held until this order is completed — this is the seller's first deal, so the payout is held as fraud protection. Once it's marked delivered and completed, the payout is released.",
    };
  }

  const stripe = getStripe();
  if (!isStripeConfigured() || !stripe) {
    return {
      ok: false,
      payoutStatus: "held",
      reason: "not_configured",
      message:
        "Payments aren't connected yet. Add your Stripe keys (see SETUP.md) to release payouts.",
    };
  }

  // Create the payout on the seller's Connect account: the seller's
  // share (order total minus the platform fee) moves to their bank.
  let payout;
  try {
    payout = await stripe.payouts.create(
      {
        amount: order.seller_amount_cents,
        currency: (order.currency ?? "USD").toLowerCase(),
      },
      {
        stripeAccount: sellerAccountId,
        idempotencyKey: `onit-payout-${order.id}`,
      }
    );
  } catch (err) {
    console.error(
      "[payouts] payout create failed for order",
      order.id,
      err instanceof Error ? err.message : err
    );
    await service
      .from("orders")
      .update({ payout_status: "failed" })
      .eq("id", order.id)
      .eq("payout_status", "held");
    return {
      ok: false,
      payoutStatus: "failed",
      reason: "failed",
      message:
        "The payout didn't go through — it will be retried. If it keeps failing, check the seller's Stripe account.",
    };
  }

  // Stripe reports the payout's own status: 'paid' when it has
  // already landed (instant payouts), otherwise 'pending' /
  // 'in_transit' — for us that means "released, on its way".
  const releasedStatus: PayoutStatus =
    payout.status === "paid" ? "paid" : "released";
  const { data: updated } = await service
    .from("orders")
    .update({
      payout_status: releasedStatus,
      payout_released_at: new Date().toISOString(),
      stripe_payout_id: payout.id,
    })
    .eq("id", order.id)
    .eq("payout_status", "held")
    .select("id")
    .limit(1);
  if (!updated || updated.length === 0) {
    // Another call released it first — nothing more to do.
    return {
      ok: false,
      payoutStatus: releasedStatus,
      payoutId: payout.id,
      reason: "already_released",
      message: "Payout already released — funds on the way to the seller's bank.",
    };
  }

  return {
    ok: true,
    payoutStatus: releasedStatus,
    payoutId: payout.id,
    message:
      releasedStatus === "paid"
        ? "Payout paid to the seller's bank."
        : "Payout released — funds on the way to the seller's bank (standard payout, usually about 2 business days).",
  };
}
