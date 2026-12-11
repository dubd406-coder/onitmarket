import { NextResponse } from "next/server";
import {
  getCurrentUser,
  getServiceSupabase,
} from "@/lib/supabase-server";
import { deliveryTablesReady, DELIVERY_SETUP_MESSAGE } from "@/lib/delivery-server";
import { DELIVERY_FEE_CENTS, courierDeliveryEarningsCents } from "@/lib/delivery-pricing";
import {
  assignLegToBidder,
  COURIER_BID_WINDOW_MINUTES,
  isCourierBiddingOpen,
  type BiddableLeg,
} from "@/lib/delivery-bidding";

export const dynamic = "force-dynamic";

/**
 * POST /api/delivery/legs/[id]/bid — a courier bids to run a leg for less
 * than the customer's offered fee. Body: { bid_cents }.
 *
 * The bid is binding and must be at least the flat-rate floor and
 * below the offered fee — and below any open bid already on the
 * leg, so a bid always undercuts to compete. Only legs with status
 * "pending" and a paid order ("placed" or later) take bids, and
 * only from a user whose role is courier. Bidding is open for
 * 15 minutes from when the order was placed
 * (delivery_orders.created_at); after that this endpoint rejects
 * new bids, while Accept at the offered fee (claim route) still
 * works anytime the leg is pending.
 *
 * When the bid wins:
 *   * if the order is already ready, the bid wins immediately —
 *     the leg is assigned to this courier at the bid amount;
 *   * otherwise the bid sits open while the place prepares the
 *     order, and the lowest open bid wins when the order becomes
 *     ready (see /api/delivery/orders/[id]/status).
 * If a courier claims the leg at the offered fee first, the leg
 * is gone and the bid never wins.
 *
 * The customer was charged the offered fee at checkout; when a
 * lower bid wins, the difference is refunded (see lib/bidding.ts).
 * The courier's earnings are their share of the agreed amount —
 * dollar amounts only, never the split.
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

  let body: { bid_cents?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const bidCents = Number(body.bid_cents);
  if (!Number.isFinite(bidCents) || Math.round(bidCents) !== bidCents) {
    return NextResponse.json(
      { error: "Enter a whole-dollar-and-cents bid amount." },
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
      { error: "Only couriers can bid on deliveries. Switch your role to courier first." },
      { status: 403 }
    );
  }

  const { data: leg } = await service
    .from("delivery_legs")
    .select("id, status, order_id, fee_cents, offered_fee_cents, agreed_fee_cents, refund_cents, orders:delivery_orders(status, created_at)")
    .eq("id", id)
    .single();
  if (!leg) {
    return NextResponse.json(
      { error: "Delivery not found." },
      { status: 404 }
    );
  }
  const legRow = leg as unknown as BiddableLeg & {
    orders: { status: string; created_at: string } | null;
  };
  if (legRow.status !== "pending") {
    return NextResponse.json(
      { error: "This delivery was already claimed." },
      { status: 409 }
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

  // 15-minute bidding window from order placement. Bids already
  // placed stay open and the lowest still wins when the order is
  // ready; Accept at the offered fee works anytime (claim route).
  if (!isCourierBiddingOpen(legRow.orders?.created_at)) {
    return NextResponse.json(
      {
        error: `Bidding closed — couriers had ${COURIER_BID_WINDOW_MINUTES} minutes from when the order was placed. You can still accept this delivery at the offered amount.`,
      },
      { status: 400 }
    );
  }

  const offered = legRow.offered_fee_cents ?? legRow.fee_cents;
  if (bidCents < DELIVERY_FEE_CENTS) {
    return NextResponse.json(
      { error: `Bids can't go below the minimum delivery amount.` },
      { status: 400 }
    );
  }
  if (bidCents >= offered) {
    return NextResponse.json(
      { error: "Your bid has to be below the offered amount to compete." },
      { status: 400 }
    );
  }

  // A bid has to undercut the lowest open bid to compete.
  const { data: openBids } = await service
    .from("delivery_leg_bids")
    .select("bid_cents")
    .eq("leg_id", id)
    .eq("status", "open")
    .order("bid_cents", { ascending: true })
    .limit(1);
  const lowestOpen = (
    (openBids as { bid_cents: number }[] | null) ?? []
  )[0]?.bid_cents;
  if (lowestOpen !== undefined && bidCents >= lowestOpen) {
    return NextResponse.json(
      { error: "There's already a lower bid on this delivery." },
      { status: 400 }
    );
  }

  const { data: inserted, error: insertError } = await service
    .from("delivery_leg_bids")
    .insert({
      leg_id: id,
      courier_id: user.id,
      bid_cents: bidCents,
      status: "open",
    })
    .select("id")
    .limit(1);
  if (insertError || !inserted || inserted.length === 0) {
    return NextResponse.json(
      { error: insertError?.message ?? "Couldn't place the bid." },
      { status: 500 }
    );
  }
  const bidId = (inserted[0] as { id: string }).id;

  // The order is already ready — the bid wins right now.
  if (orderStatus === "ready") {
    const { assigned } = await assignLegToBidder(
      service,
      legRow,
      user.id,
      bidCents,
      bidId
    );
    if (assigned) {
      return NextResponse.json({
        ok: true,
        won: true,
        leg_id: id,
        agreed_fee_cents: bidCents,
        courier_earnings_cents: courierDeliveryEarningsCents(bidCents),
      });
    }
    // Someone else took it in the meantime — the bid is moot.
    await service
      .from("delivery_leg_bids")
      .update({ status: "lost" })
      .eq("id", bidId);
    return NextResponse.json(
      { error: "This delivery was already claimed." },
      { status: 409 }
    );
  }

  return NextResponse.json({
    ok: true,
    won: false,
    leg_id: id,
    bid_cents: bidCents,
    courier_earnings_cents: courierDeliveryEarningsCents(bidCents),
    lowest_bid_cents: bidCents,
  });
}
