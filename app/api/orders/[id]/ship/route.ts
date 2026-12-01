import { NextResponse } from "next/server";
import { isStripeConfigured } from "@/lib/stripe";
import { releasePayout } from "@/lib/payouts";
import {
  getCurrentUser,
  getServiceSupabase,
  isSupabaseConfigured,
} from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

/**
 * POST /api/orders/[id]/ship — seller ships an order, with tracking.
 * Body: { carrier, tracking_number }.
 *
 * This is the payout trigger (Phase 2b): recording tracking marks
 * the order shipped, and for a TRUSTED seller (verified + a
 * completed deal) it releases the payout right away — on shipment,
 * not on delivery. For a new/unverified seller the payout stays
 * held until the order is completed. Returns the order and the
 * payout outcome, so the UI can say plainly what happened.
 *
 * Carriers: USPS, UPS, FedEx, DHL, Other, or "Local pickup" (for
 * in-person handovers, where there is no tracking number — the
 * payout then releases on completion instead).
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: orderId } = await params;
  // Shipping with tracking is a payments action — like checkout and
  // onboarding it needs Stripe connected, or there is no payout to
  // release. Checked first so demo mode gets a clear 503, not a
  // crash.
  if (!isStripeConfigured()) {
    return NextResponse.json(
      {
        error:
          "Payments aren't connected yet. Add your Stripe keys (see SETUP.md) to ship with tracking and release payouts.",
      },
      { status: 503 }
    );
  }
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase isn't connected yet." },
      { status: 503 }
    );
  }
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sign in to ship an order." },
      { status: 401 }
    );
  }

  let carrier = "";
  let trackingNumber = "";
  try {
    const body = await request.json();
    carrier = String(body.carrier ?? "").trim();
    trackingNumber = String(body.tracking_number ?? "").trim();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  if (!carrier) {
    return NextResponse.json(
      { error: "Choose a carrier — the buyer needs to know how it's coming." },
      { status: 400 }
    );
  }
  if (carrier !== "Local pickup" && !trackingNumber) {
    return NextResponse.json(
      {
        error:
          "Add the tracking number — the payout releases once the item is on its way with tracking.",
      },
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

  const { data: orderRow } = await service
    .from("orders")
    .select("id, seller_id, status, payout_status")
    .eq("id", orderId)
    .single();
  const order = (orderRow as unknown as { id: string; seller_id: string; status: string; payout_status: string } | null) ?? null;
  if (!order) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }
  if (order.seller_id !== user.id) {
    return NextResponse.json(
      { error: "Only the seller can ship this order." },
      { status: 403 }
    );
  }
  if (order.status !== "paid") {
    return NextResponse.json(
      { error: `This order can't be shipped — it's ${order.status}.` },
      { status: 400 }
    );
  }

  const { error: shipError } = await service
    .from("orders")
    .update({
      status: "shipped",
      tracking_carrier: carrier,
      tracking_number: trackingNumber || null,
      shipped_at: new Date().toISOString(),
    })
    .eq("id", order.id)
    .eq("status", "paid");
  if (shipError) {
    return NextResponse.json(
      { error: shipError.message },
      { status: 500 }
    );
  }

  // Local pickup has no tracking, so there is nothing to release
  // on — the payout releases when the order is completed instead.
  if (!trackingNumber) {
    return NextResponse.json({
      ok: true,
      payout_status: "held",
      payout_message:
        "Marked as handed over. The payout releases when the order is completed.",
    });
  }

  const payout = await releasePayout(order.id);
  return NextResponse.json({
    ok: true,
    payout_status: payout.payoutStatus,
    payout_message: payout.message,
    payout_id: payout.payoutId ?? null,
  });
}
