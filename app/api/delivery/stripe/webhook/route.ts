import { NextResponse } from "next/server";
import type Stripe from "stripe";
import {
  extractCheckoutShippingAddress,
  getStripe,
  isStripeConfigured,
} from "@/lib/stripe";
import { getServiceSupabase } from "@/lib/supabase-server";
import { settleCounterOffer } from "@/lib/delivery-bidding";

export const dynamic = "force-dynamic";

/**
 * POST /api/delivery/stripe/webhook — Stripe sends delivery payment events here.
 * No auth: Stripe proves the request with its signature header
 * (STRIPE_WEBHOOK_SECRET). The raw body is read with request.text()
 * — do not parse it as JSON first, or the signature won't verify.
 *
 * Events handled:
 *   checkout.session.completed        → order paid ("placed"), legs
 *                                     active and claimable by couriers;
 *                                     a counter-offer difference payment
 *                                     (metadata.counter_bid_id) instead
 *                                     assigns that leg to the courier
 *   checkout.session.async_payment_failed → order cancelled
 *   checkout.session.expired          → order cancelled
 * Counter-offer sessions never cancel the order on expiry/failure —
 * the leg just stays pending and the customer can retry or decline.
 * Anything else is logged and ignored (200, no crash).
 *
 * Configure the endpoint in Stripe (Dashboard → Developers →
 * Webhooks) with exactly these three events; see SETUP.md.
 */
export async function POST(request: Request) {
  const stripe = getStripe();
  // The delivery webhook is a SEPARATE Stripe endpoint from the
  // Marketplace webhook, so it has its own signing secret.
  // Set DELIVERY_STRIPE_WEBHOOK_SECRET to that endpoint's secret;
  // it falls back to STRIPE_WEBHOOK_SECRET only if unset.
  const webhookSecret =
    process.env.DELIVERY_STRIPE_WEBHOOK_SECRET ??
    process.env.STRIPE_WEBHOOK_SECRET;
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

  if (
    event.type === "checkout.session.completed" ||
    event.type === "checkout.session.async_payment_succeeded"
  ) {
    const session = event.data.object as Stripe.Checkout.Session;

    // Async methods can complete unpaid — never place an order or
    // settle a counter-offer until Stripe says the money moved.
    if (session.payment_status !== "paid") {
      return NextResponse.json({ received: true, unpaid: true });
    }

    // Counter-offer difference payment: the customer accepted a
    // courier's offer up and paid the extra. Assign the leg at the
    // counter-offer amount (or refund the difference if the leg was
    // claimed meanwhile). Never touches the order's status.
    const counterBidId = session.metadata?.counter_bid_id;
    if (counterBidId) {
      const paymentIntentId =
        typeof session.payment_intent === "string"
          ? session.payment_intent
          : session.payment_intent?.id ?? null;
      await settleCounterOffer(service, counterBidId, paymentIntentId);
      return NextResponse.json({ received: true });
    }

    const orderId = session.metadata?.order_id;
    const paymentIntentId =
      typeof session.payment_intent === "string"
        ? session.payment_intent
        : session.payment_intent?.id ?? null;

    type WebhookOrder = { id: string; status: string };
    let order: WebhookOrder | null = null;
    if (orderId) {
      const { data } = await service
        .from("delivery_orders")
        .select("id, status")
        .eq("id", orderId)
        .single();
      order = (data as unknown as WebhookOrder | null) ?? null;
    }
    if (!order) {
      const { data } = await service
        .from("delivery_orders")
        .select("id, status")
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

    // The buyer's confirmed delivery address from Checkout. Read
    // it with the shared helper: the current Stripe API version
    // puts it under collected_information.shipping_details, not
    // the top-level shipping_details field (reading only the
    // top-level field silently saves nothing). Only overwrite the
    // address the customer typed at checkout when Stripe actually
    // collected one.
    const shippingDetails = extractCheckoutShippingAddress(session);
    const update: Record<string, unknown> = {
      status: "placed",
      stripe_payment_intent_id: paymentIntentId,
      stripe_checkout_session_id: session.id,
      stripe_receipt_url: receiptUrl,
    };
    if (shippingDetails) {
      update.delivery_address = shippingDetails;
    }

    await service
      .from("delivery_orders")
      .update(update)
      .eq("id", order.id)
      .eq("status", "pending");

    // Legs are already "pending" (claimable) from checkout; the
    // order moving to "placed" is what tells partners and couriers
    // the order is real and paid.
    return NextResponse.json({ received: true });
  }

  if (
    event.type === "checkout.session.async_payment_failed" ||
    event.type === "checkout.session.expired"
  ) {
    const session = event.data.object as Stripe.Checkout.Session;
    // A counter-offer checkout expiring/failing changes nothing:
    // the order stays placed, the leg stays pending.
    if (session.metadata?.counter_bid_id) {
      return NextResponse.json({ received: true });
    }
    const orderId = session.metadata?.order_id;
    if (orderId) {
      // Only cancel orders still waiting for payment.
      await service
        .from("delivery_orders")
        .update({ status: "cancelled" })
        .eq("id", orderId)
        .eq("status", "pending");
    } else {
      await service
        .from("delivery_orders")
        .update({ status: "cancelled" })
        .eq("stripe_checkout_session_id", session.id)
        .eq("status", "pending");
    }
    return NextResponse.json({ received: true });
  }

  console.log(`[stripe webhook] unhandled event type: ${event.type}`);
  return NextResponse.json({ received: true });
}
