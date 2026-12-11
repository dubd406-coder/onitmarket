import { NextResponse } from "next/server";
import {
  getCurrentUser,
  getServiceSupabase,
} from "@/lib/supabase-server";
import { deliveryTablesReady, DELIVERY_SETUP_MESSAGE } from "@/lib/delivery-server";
import { COUNTER_OFFER_STATUS } from "@/lib/delivery-bidding";

export const dynamic = "force-dynamic";

/**
 * POST /api/delivery/legs/[id]/counter/[bidId]/decline — the
 * customer says no to a courier's counter-offer up. The
 * counter-offer is marked lost; the leg stays pending for
 * accept-at-offered or other counter-offers. No money moves.
 */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string; bidId: string }> }
) {
  const { id, bidId } = await params;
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

  const { data: legRow } = await service
    .from("delivery_legs")
    .select("id, orders:delivery_orders(customer_id)")
    .eq("id", id)
    .single();
  const leg = legRow as unknown as {
    id: string;
    orders: { customer_id: string } | null;
  } | null;
  if (!leg) {
    return NextResponse.json(
      { error: "Delivery not found." },
      { status: 404 }
    );
  }
  if (leg.orders?.customer_id !== user.id) {
    return NextResponse.json(
      { error: "Only the customer who placed this order can decline a counter-offer." },
      { status: 403 }
    );
  }

  const { data: updated, error } = await service
    .from("delivery_leg_bids")
    .update({ status: "lost" })
    .eq("id", bidId)
    .eq("leg_id", id)
    .eq("status", COUNTER_OFFER_STATUS)
    .select("id")
    .limit(1);
  if (error || !updated || updated.length === 0) {
    return NextResponse.json(
      { error: "That counter-offer is no longer available." },
      { status: 409 }
    );
  }
  return NextResponse.json({ ok: true });
}
