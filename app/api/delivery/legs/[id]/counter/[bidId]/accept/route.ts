import { CRYPTO_EXCLUDED } from "@/lib/stablecoin";
import { NextResponse } from "next/server";
import { getStripe, isStripeConfigured } from "@/lib/stripe";
import {
  getCurrentUser,
  getServiceSupabase,
} from "@/lib/supabase-server";
import { deliveryTablesReady, DELIVERY_SETUP_MESSAGE } from "@/lib/delivery-server";
import { formatPrice } from "@/lib/delivery-pricing";
import { COUNTER_OFFER_STATUS } from "@/lib/delivery-bidding";

export const dynamic = "force-dynamic";

/**
 * POST /api/delivery/legs/[id]/counter/[bidId]/accept — the
 * customer accepts a courier's counter-offer up.
 *
 * The customer already paid the offered fee at checkout, so this
 * starts a Stripe Checkout for ONLY the difference (counter-offer
 * minus offered fee). The leg is NOT assigned here — assignment
 * happens in the delivery Stripe webhook when the payment confirms
 * (settleCounterOffer in lib/delivery-bidding.ts), so an abandoned
 * checkout changes nothing and the customer can retry or decline.
 * If the leg gets claimed at the offered fee while the customer is
 * paying, the webhook refunds the difference in full.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; bidId: string }> }
) {
  const { id, bidId } = await params;
  const stripe = getStripe();
  if (!isStripeConfigured() || !stripe) {
    return NextResponse.json(
      { error: "Payments aren't connected yet." },
      { status: 503 }
    );
  }
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  }
  const service = getServiceSupabase();
  if (!service) {
    return NextResponse.json(
      { error: "Supabase isn't configured." },
      { status: 503 }
    );
  }
  if (!(await deliveryTablesReady(service))) {
    return NextResponse.json(
      { error: DELIVERY_SETUP_MESSAGE },
      { status: 503 }
    );
  }

  const { data: bidRow, error: bidError } = await service
    .from("delivery_leg_bids")
    .select("id, leg_id, courier_id, bid_cents, status, stripe_checkout_session_id")
    .eq("id", bidId)
    .eq("leg_id", id)
    .single();
  if (bidError || !bidRow) {
    // Pre-migration-016 the session column doesn't exist and no
    // counter-offers can exist either — fail gracefully.
    return NextResponse.json(
      { error: "That counter-offer is no longer available." },
      { status: 404 }
    );
  }
  const bid = bidRow as {
    id: string;
    leg_id: string;
    courier_id: string;
    bid_cents: number;
    status: string;
    stripe_checkout_session_id: string | null;
  };
  if (bid.status !== COUNTER_OFFER_STATUS) {
    return NextResponse.json(
      { error: "That counter-offer is no longer available." },
      { status: 409 }
    );
  }

  const { data: legRow } = await service
    .from("delivery_legs")
    .select(
      "id, status, order_id, fee_cents, offered_fee_cents, partner:delivery_partners(name), orders:delivery_orders(customer_id, status)"
    )
    .eq("id", id)
    .single();
  const leg = legRow as unknown as {
    id: string;
    status: string;
    order_id: string;
    fee_cents: number;
    offered_fee_cents: number | null;
    partner: { name: string } | null;
    orders: { customer_id: string; status: string } | null;
  } | null;
  if (!leg) {
    return NextResponse.json(
      { error: "Delivery not found." },
      { status: 404 }
    );
  }
  if (leg.orders?.customer_id !== user.id) {
    return NextResponse.json(
      { error: "Only the customer who placed this order can accept a counter-offer." },
      { status: 403 }
    );
  }
  if (leg.status !== "pending") {
    return NextResponse.json(
      { error: "This delivery already has a courier." },
      { status: 409 }
    );
  }

  const offered = leg.offered_fee_cents ?? leg.fee_cents;
  const diffCents = bid.bid_cents - offered;
  if (diffCents <= 0) {
    return NextResponse.json(
      { error: "That counter-offer is no longer available." },
      { status: 409 }
    );
  }

  const origin = new URL(request.url).origin;
  let session;
  try {
    session = await stripe.checkout.sessions.create({
      mode: "payment",
      // Card-only until stablecoin is deliberately enabled (lib/stablecoin.ts).
      ...CRYPTO_EXCLUDED,
      line_items: [
        {
          price_data: {
            currency: "usd",
            product_data: {
              name: `Extra delivery amount${leg.partner?.name ? ` — ${leg.partner.name}` : ""}`,
              description: `Courier counter-offer ${formatPrice(bid.bid_cents)} (you already paid ${formatPrice(offered)})`,
            },
            unit_amount: diffCents,
          },
          quantity: 1,
        },
      ],
      metadata: {
        kind: "delivery_counter_offer",
        counter_bid_id: bid.id,
        leg_id: leg.id,
        order_id: leg.order_id,
        customer_id: user.id,
      },
      success_url: `${origin}/delivery/orders/${leg.order_id}?counter=paid`,
      cancel_url: `${origin}/delivery/orders/${leg.order_id}?counter=cancelled`,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Couldn't start checkout: ${err.message}`
            : "Couldn't start checkout.",
      },
      { status: 500 }
    );
  }

  await service
    .from("delivery_leg_bids")
    .update({ stripe_checkout_session_id: session.id })
    .eq("id", bid.id);

  return NextResponse.json({
    url: session.url,
    counter_cents: bid.bid_cents,
    diff_cents: diffCents,
  });
}
