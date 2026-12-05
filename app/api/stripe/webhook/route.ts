import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripe, isStripeConfigured } from "@/lib/stripe";
import { promotionStartFor } from "@/lib/promotions";
import { getServiceSupabase } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

/**
 * POST /api/stripe/webhook — Stripe sends payment events here.
 * No auth: Stripe proves the request with its signature header
 * (STRIPE_WEBHOOK_SECRET). The raw body is read with request.text()
 * — do not parse it as JSON first, or the signature won't verify.
 *
 * Events handled:
 *   checkout.session.completed        → order paid, listing sold
 *                                     (or promotion activated, when
 *                                     metadata.type is "promotion";
 *                                     or appraisal marked paid, when
 *                                     metadata.type is "appraisal")
 *   checkout.session.async_payment_failed → order cancelled
 *                                     (or pending promotion removed;
 *                                     an appraisal session just stays
 *                                     unpaid and payable)
 *   checkout.session.expired          → order cancelled
 *                                     (or pending promotion removed;
 *                                     an appraisal session just stays
 *                                     unpaid and payable)
 * Anything else is logged and ignored (200, no crash).
 *
 * Configure the endpoint in Stripe (Dashboard → Developers →
 * Webhooks) with exactly these three events; see SETUP.md.
 */
export async function POST(request: Request) {
  const stripe = getStripe();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!isStripeConfigured() || !stripe || !webhookSecret) {
    return NextResponse.json(
      { error: "Stripe isn't connected yet." },
      { status: 503 }
    );
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json(
      { error: "Missing stripe-signature header." },
      { status: 400 }
    );
  }

  let event: Stripe.Event;
  try {
    const rawBody = await request.text();
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err) {
    console.error(
      "[stripe webhook] signature verification failed:",
      err instanceof Error ? err.message : err
    );
    return NextResponse.json(
      { error: "Webhook signature verification failed." },
      { status: 400 }
    );
  }

  const service = getServiceSupabase();
  if (!service) {
    return NextResponse.json(
      { error: "Supabase isn't configured." },
      { status: 503 }
    );
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;

    // Promotion payment (Phase 5C): activate the promotion ONLY on
    // a completed session — never on an unpaid one. The session's
    // metadata.type is "promotion" (order sessions don't set type).
    if (session.metadata?.type === "promotion") {
      await activatePromotion(session, service);
      return NextResponse.json({ received: true });
    }

    // Detailed-appraisal payment: mark the appraisal paid ONLY on
    // a completed session — never on an unpaid one. The session's
    // metadata.type is "appraisal".
    if (session.metadata?.type === "appraisal") {
      await markAppraisalPaid(session, service);
      return NextResponse.json({ received: true });
    }

    const orderId = session.metadata?.order_id;
    const paymentIntentId =
      typeof session.payment_intent === "string"
        ? session.payment_intent
        : session.payment_intent?.id ?? null;

    // Find the order by metadata, falling back to the session id.
    type WebhookOrder = { id: string; listing_id: string; status: string };
    let order: WebhookOrder | null = null;
    if (orderId) {
      const { data } = await service
        .from("orders")
        .select("id, listing_id, status")
        .eq("id", orderId)
        .single();
      order = (data as unknown as WebhookOrder | null) ?? null;
    }
    if (!order) {
      const { data } = await service
        .from("orders")
        .select("id, listing_id, status")
        .eq("stripe_checkout_session_id", session.id)
        .single();
      order = (data as unknown as WebhookOrder | null) ?? null;
    }
    if (!order) {
      console.error(
        "[stripe webhook] checkout.session.completed with no matching order:",
        session.id
      );
      return NextResponse.json({ received: true });
    }

    // Already handled (e.g. a duplicate delivery) — stay idempotent.
    if (order.status !== "pending") {
      return NextResponse.json({ received: true });
    }

    // Receipt URL lives on the charge behind the payment intent.
    let receiptUrl: string | null = null;
    if (paymentIntentId) {
      try {
        const intent = await stripe.paymentIntents.retrieve(paymentIntentId, {
          expand: ["latest_charge"],
        });
        const charge = intent.latest_charge;
        if (charge && typeof charge === "object") {
          receiptUrl = charge.receipt_url ?? null;
        }
      } catch (err) {
        console.error(
          "[stripe webhook] couldn't load receipt for order",
          order.id,
          err instanceof Error ? err.message : err
        );
      }
    }

    await service
      .from("orders")
      .update({
        status: "paid",
        stripe_payment_intent_id: paymentIntentId,
        stripe_checkout_session_id: session.id,
        stripe_receipt_url: receiptUrl,
        // The buyer's confirmed mailing address (Phase 2b) — the
        // seller ships to this address; tracking + this address
        // together are the shipment proof for the payout. (Typed
        // loosely: stripe-node's Session type doesn't expose
        // shipping_details in this version.)
        shipping_address:
          (
            session as unknown as {
              shipping_details?: Record<string, unknown> | null;
            }
          ).shipping_details ?? null,
      })
      .eq("id", order.id);

    await service
      .from("listings")
      .update({ status: "sold" })
      .eq("id", order.listing_id);

    return NextResponse.json({ received: true });
  }

  if (
    event.type === "checkout.session.async_payment_failed" ||
    event.type === "checkout.session.expired"
  ) {
    const session = event.data.object as Stripe.Checkout.Session;

    // A failed/expired promotion session never activates — just
    // drop the pending promotion row so it doesn't linger.
    if (session.metadata?.type === "promotion") {
      const promotionId = session.metadata?.promotion_id;
      if (promotionId) {
        await service
          .from("promotions")
          .delete()
          .eq("id", promotionId)
          .eq("status", "pending");
      } else {
        await service
          .from("promotions")
          .delete()
          .eq("stripe_checkout_session_id", session.id)
          .eq("status", "pending");
      }
      return NextResponse.json({ received: true });
    }

    // A failed/expired appraisal session never marks the appraisal
    // paid — the request stays unpaid and payable, so just return.
    if (session.metadata?.type === "appraisal") {
      return NextResponse.json({ received: true });
    }

    const orderId = session.metadata?.order_id;
    if (orderId) {
      // Only cancel orders still waiting for payment.
      await service
        .from("orders")
        .update({ status: "cancelled" })
        .eq("id", orderId)
        .eq("status", "pending");
    } else {
      await service
        .from("orders")
        .update({ status: "cancelled" })
        .eq("stripe_checkout_session_id", session.id)
        .eq("status", "pending");
    }
    return NextResponse.json({ received: true });
  }

  console.log(`[stripe webhook] unhandled event type: ${event.type}`);
  return NextResponse.json({ received: true });
}

/**
 * Activate a paid promotion (Phase 5C). Called only from
 * checkout.session.completed, so a promotion can never activate
 * on an unpaid session.
 *
 * - Finds the promotion by metadata, falling back to the session id.
 * - Idempotent: a promotion already marked paid is left alone
 *   (e.g. a duplicate delivery).
 * - A second purchase EXTENDS the current promotion: the new period
 *   starts at the existing promoted_until when the listing is still
 *   promoted, otherwise now. The listing's promoted_until is then
 *   set to the new end date.
 */
async function activatePromotion(
  session: Stripe.Checkout.Session,
  service: NonNullable<ReturnType<typeof getServiceSupabase>>
): Promise<void> {
  type WebhookPromotion = {
    id: string;
    listing_id: string;
    status: string;
    duration_days: number;
  };
  const promotionId = session.metadata?.promotion_id;
  let promotion: WebhookPromotion | null = null;
  if (promotionId) {
    const { data } = await service
      .from("promotions")
      .select("id, listing_id, status, duration_days")
      .eq("id", promotionId)
      .single();
    promotion = (data as unknown as WebhookPromotion | null) ?? null;
  }
  if (!promotion) {
    const { data } = await service
      .from("promotions")
      .select("id, listing_id, status, duration_days")
      .eq("stripe_checkout_session_id", session.id)
      .single();
    promotion = (data as unknown as WebhookPromotion | null) ?? null;
  }
  if (!promotion) {
    console.error(
      "[stripe webhook] checkout.session.completed (promotion) with no matching promotion:",
      session.id
    );
    return;
  }

  // Already handled (e.g. a duplicate delivery) — stay idempotent.
  if (promotion.status !== "pending") return;

  const { data: listingRow } = await service
    .from("listings")
    .select("id, promoted_until")
    .eq("id", promotion.listing_id)
    .single();
  if (!listingRow) {
    console.error(
      "[stripe webhook] promotion with no matching listing:",
      promotion.id
    );
    return;
  }
  const listing = listingRow as unknown as {
    id: string;
    promoted_until: string | null;
  };

  const now = new Date();
  const startsAt = promotionStartFor(listing, now);
  const endsAt = new Date(
    startsAt.getTime() + promotion.duration_days * 24 * 60 * 60 * 1000
  );

  await service
    .from("promotions")
    .update({
      status: "paid",
      starts_at: startsAt.toISOString(),
      ends_at: endsAt.toISOString(),
      stripe_checkout_session_id: session.id,
    })
    .eq("id", promotion.id)
    .eq("status", "pending");

  await service
    .from("listings")
    .update({ promoted_until: endsAt.toISOString() })
    .eq("id", listing.id);
}

/**
 * Mark a detailed appraisal paid. Called only from
 * checkout.session.completed, so an appraisal can never be marked
 * paid on an unpaid session.
 *
 * - Finds the appraisal by metadata, falling back to the session id.
 * - Idempotent: an appraisal already marked paid is left alone
 *   (e.g. a duplicate delivery). The update is conditional on
 *   paid = false for the same reason.
 */
async function markAppraisalPaid(
  session: Stripe.Checkout.Session,
  service: NonNullable<ReturnType<typeof getServiceSupabase>>
): Promise<void> {
  type WebhookAppraisal = { id: string; paid: boolean };
  const appraisalId = session.metadata?.appraisal_id;
  let appraisal: WebhookAppraisal | null = null;
  if (appraisalId) {
    const { data } = await service
      .from("appraisals")
      .select("id, paid")
      .eq("id", appraisalId)
      .single();
    appraisal = (data as unknown as WebhookAppraisal | null) ?? null;
  }
  if (!appraisal) {
    const { data } = await service
      .from("appraisals")
      .select("id, paid")
      .eq("stripe_session_id", session.id)
      .single();
    appraisal = (data as unknown as WebhookAppraisal | null) ?? null;
  }
  if (!appraisal) {
    console.error(
      "[stripe webhook] checkout.session.completed (appraisal) with no matching appraisal:",
      session.id
    );
    return;
  }

  // Already handled (e.g. a duplicate delivery) — stay idempotent.
  if (appraisal.paid) return;

  await service
    .from("appraisals")
    .update({ paid: true, stripe_session_id: session.id })
    .eq("id", appraisal.id)
    .eq("paid", false);
}
