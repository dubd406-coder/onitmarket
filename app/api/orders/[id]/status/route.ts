import { NextResponse } from "next/server";
import {
  getCurrentUser,
  getServiceSupabase,
  isSupabaseConfigured,
} from "@/lib/supabase-server";
import { releasePayout } from "@/lib/payouts";

export const dynamic = "force-dynamic";

/**
 * POST /api/orders/[id]/status — buyer-confirmed delivery/completion.
 * Body: { status: "delivered" | "completed" }
 *
 * Only the BUYER may mark delivered/completed. Before this route the
 * seller could flip both from the browser and release a first-deal
 * payout with no buyer confirmation. Transitions are conditional on
 * the current status so racing calls cannot skip steps:
 *   shipped → delivered → completed (buyer only)
 * Completing lifts the first-deal hold; the client then calls
 * /release-payout as before.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: orderId } = await params;
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Supabase isn't connected yet." }, { status: 503 });
  }
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  }
  let next: string;
  try {
    const body = await request.json();
    next = String(body.status ?? "");
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const from = next === "delivered" ? "shipped" : next === "completed" ? "delivered" : null;
  if (!from) {
    return NextResponse.json({ error: "Invalid status." }, { status: 400 });
  }
  const service = getServiceSupabase();
  if (!service) {
    return NextResponse.json({ error: "Supabase isn't configured." }, { status: 503 });
  }
  const { data: orderRow } = await service
    .from("orders")
    .select("id, buyer_id, status")
    .eq("id", orderId)
    .single();
  const order = orderRow as unknown as {
    id: string;
    buyer_id: string;
    status: string;
  } | null;
  if (!order) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }
  if (order.buyer_id !== user.id) {
    return NextResponse.json(
      { error: "Only the buyer can confirm delivery or completion." },
      { status: 403 }
    );
  }
  const { data: updated, error } = await service
    .from("orders")
    .update({ status: next })
    .eq("id", orderId)
    .eq("status", from)
    .select("id");
  if (error) {
    return NextResponse.json({ error: "Couldn't update the order." }, { status: 500 });
  }
  if (!updated || updated.length === 0) {
    return NextResponse.json(
      { error: `This order isn't ${from} right now.` },
      { status: 409 }
    );
  }
  // Completion lifts the first-deal hold — release server-side so
  // the buyer never needs the seller-only release endpoint.
  if (next === "completed") {
    const payout = await releasePayout(orderId);
    return NextResponse.json({
      ok: true,
      status: next,
      payout_message: payout.message,
    });
  }
  return NextResponse.json({ ok: true, status: next });
}
