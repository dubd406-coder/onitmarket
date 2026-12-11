import { NextResponse } from "next/server";
import {
  getCurrentUser,
  getServiceSupabase,
} from "@/lib/supabase-server";
import { deliveryTablesReady, DELIVERY_SETUP_MESSAGE } from "@/lib/delivery-server";
import { courierDeliveryEarningsCents } from "@/lib/delivery-pricing";
import {
  COUNTER_OFFER_STATUS,
  MAX_COUNTER_OFFER_CENTS,
  MIN_COUNTER_DIFF_CENTS,
  type BiddableLeg,
} from "@/lib/delivery-bidding";

export const dynamic = "force-dynamic";

/**
 * POST /api/delivery/legs/[id]/counter — a courier counter-offers
 * UP: "I'll do it for more than the offered fee." Body:
 * { counter_cents }.
 *
 * Derrick's rule (Dec 11, 2026): if the customer isn't getting any
 * couriers to bite, a courier can offer up to the customer, but the
 * customer has to accept. So a counter-offer is only allowed while
 * the leg is still pending/unassigned AND nobody has bitten yet
 * (no open down-bids). It is allowed after the 15-minute
 * down-bidding window — that's exactly when nobody bit. It never
 * wins on its own: the customer sees it on their order page and
 * must accept and pay the difference (see .../counter/[bidId]/accept
 * and settleCounterOffer in lib/delivery-bidding.ts).
 *
 * One open counter-offer per courier per leg — a new one replaces
 * the courier's previous one. Requires migration 016
 * (status 'counter_open'); before it runs, this fails gracefully
 * with a setup message instead of a raw DB error.
 * Earnings are dollar amounts only, never the split.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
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

  let body: { counter_cents?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const counterCents = Number(body.counter_cents);
  if (!Number.isFinite(counterCents) || Math.round(counterCents) !== counterCents) {
    return NextResponse.json(
      { error: "Enter a whole-dollar-and-cents amount." },
      { status: 400 }
    );
  }

  const { data: profile } = await service
    .from("profiles")
    .select("role, roles")
    .eq("id", user.id)
    .single();
  const prof = profile as { role?: string; roles?: string[] } | null;
  if (!(prof?.roles?.includes("courier") || prof?.role === "courier")) {
    return NextResponse.json(
      { error: "Only couriers can counter-offer on deliveries. Switch your role to courier first." },
      { status: 403 }
    );
  }

  const { data: leg } = await service
    .from("delivery_legs")
    .select("id, status, order_id, fee_cents, offered_fee_cents, orders:delivery_orders(status, customer_id)")
    .eq("id", id)
    .single();
  if (!leg) {
    return NextResponse.json(
      { error: "Delivery not found." },
      { status: 404 }
    );
  }
  const legRow = leg as unknown as BiddableLeg & {
    orders: { status: string; customer_id: string } | null;
  };
  if (legRow.status !== "pending") {
    return NextResponse.json(
      { error: "This delivery was already claimed." },
      { status: 409 }
    );
  }
  if (legRow.orders?.customer_id === user.id) {
    return NextResponse.json(
      { error: "You can't counter-offer on your own order." },
      { status: 403 }
    );
  }
  const orderStatus = legRow.orders?.status;
  if (
    orderStatus !== "placed" &&
    orderStatus !== "accepted" &&
    orderStatus !== "preparing" &&
    orderStatus !== "ready"
  ) {
    return NextResponse.json(
      { error: "This order isn't ready for a courier yet." },
      { status: 400 }
    );
  }

  // Nobody has bitten yet: an open down-bid means a courier is
  // already in at or below the offered fee, so asking the customer
  // for more is off the table.
  const { data: openBids } = await service
    .from("delivery_leg_bids")
    .select("id")
    .eq("leg_id", id)
    .eq("status", "open")
    .limit(1);
  if (openBids && openBids.length > 0) {
    return NextResponse.json(
      {
        error:
          "A courier has already bid on this delivery — counter-offers only open when nobody bites. You can still accept it at the offered amount.",
      },
      { status: 409 }
    );
  }

  const offered = legRow.offered_fee_cents ?? legRow.fee_cents;
  if (counterCents < offered + MIN_COUNTER_DIFF_CENTS) {
    return NextResponse.json(
      {
        error:
          "Your counter-offer has to be above the offered amount — or just accept the delivery at the offered amount.",
      },
      { status: 400 }
    );
  }
  if (counterCents > MAX_COUNTER_OFFER_CENTS) {
    return NextResponse.json(
      { error: "That counter-offer is too high." },
      { status: 400 }
    );
  }

  // One open counter-offer per courier per leg: retire the old one.
  await service
    .from("delivery_leg_bids")
    .update({ status: "lost" })
    .eq("leg_id", id)
    .eq("courier_id", user.id)
    .eq("status", COUNTER_OFFER_STATUS);

  const { data: inserted, error: insertError } = await service
    .from("delivery_leg_bids")
    .insert({
      leg_id: id,
      courier_id: user.id,
      bid_cents: counterCents,
      status: COUNTER_OFFER_STATUS,
    })
    .select("id")
    .limit(1);
  if (insertError || !inserted || inserted.length === 0) {
    // Before migration 016 the 'counter_open' status is rejected by
    // the check constraint — surface a setup message, not the raw error.
    const setupPending =
      insertError?.message?.includes("delivery_leg_bids_status_check") ||
      insertError?.code === "23514";
    return NextResponse.json(
      {
        error: setupPending
          ? "Counter-offers aren't set up yet — check back soon."
          : "Couldn't send the counter-offer.",
      },
      { status: setupPending ? 503 : 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    leg_id: id,
    counter_bid_id: (inserted[0] as { id: string }).id,
    counter_cents: counterCents,
    courier_earnings_cents: courierDeliveryEarningsCents(counterCents),
  });
}
