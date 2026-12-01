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
 * POST /api/orders/[id]/release-payout — retry (or trigger) the
 * seller's payout release for an order (Phase 2b).
 *
 * Used when an order is completed (the first-deal hold lifts) and
 * as a retry when an earlier release failed or the funds were still
 * clearing. Only the seller can call it, only while the payout is
 * still held or failed, and releasePayout itself guards against
 * paying twice. Returns the payout outcome.
 */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: orderId } = await params;
  if (!isStripeConfigured()) {
    return NextResponse.json(
      {
        error:
          "Payments aren't connected yet. Add your Stripe keys (see SETUP.md) to release payouts.",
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
      { error: "Sign in to release a payout." },
      { status: 401 }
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
      { error: "Only the seller can release this payout." },
      { status: 403 }
    );
  }
  if (order.payout_status !== "held" && order.payout_status !== "failed") {
    return NextResponse.json({
      ok: false,
      payout_status: order.payout_status,
      payout_message: `Payout is already ${order.payout_status} for this order.`,
    });
  }
  if (order.status !== "shipped" && order.status !== "completed") {
    return NextResponse.json(
      {
        error: `Payouts release on shipment or completion — this order is ${order.status}.`,
      },
      { status: 400 }
    );
  }

  const payout = await releasePayout(order.id);
  return NextResponse.json({
    ok: payout.ok,
    payout_status: payout.payoutStatus,
    payout_message: payout.message,
    payout_id: payout.payoutId ?? null,
  });
}
