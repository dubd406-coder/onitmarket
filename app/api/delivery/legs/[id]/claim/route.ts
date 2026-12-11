import { NextResponse } from "next/server";
import {
  getCurrentUser,
  getServiceSupabase,
} from "@/lib/supabase-server";
import { deliveryTablesReady, DELIVERY_SETUP_MESSAGE } from "@/lib/delivery-server";

export const dynamic = "force-dynamic";

/**
 * POST /api/delivery/legs/[id]/claim — a courier claims an available leg.
 * Only legs with status "pending" and an order that is paid
 * ("placed" or later) can be claimed, and only by a user whose
 * role is courier. The claim is atomic: the update only succeeds
 * while the leg is still "pending", so two couriers can't claim
 * the same leg. Claiming at the offered fee beats every open bid
 * on the leg — the agreed amount is the offered fee, and the
 * open bids are marked lost.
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

  const { data: profile } = await service
    .from("profiles")
    .select("role, roles")
    .eq("id", user.id)
    .single();
  const prof = profile as { role?: string; roles?: string[] } | null;
  if (!(prof?.roles?.includes("courier") || prof?.role === "courier")) {
    return NextResponse.json(
      { error: "Only couriers can claim deliveries. Switch your role to courier first." },
      { status: 403 }
    );
  }

  const { data: leg } = await service
    .from("delivery_legs")
    .select("id, status, order_id, fee_cents, offered_fee_cents, orders:delivery_orders(status)")
    .eq("id", id)
    .single();
  if (!leg) {
    return NextResponse.json(
      { error: "Delivery not found." },
      { status: 404 }
    );
  }
  const legRow = leg as unknown as {
    id: string;
    status: string;
    order_id: string;
    fee_cents: number;
    offered_fee_cents: number | null;
    orders: { status: string } | null;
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

  // Atomic claim: only succeeds while the leg is still pending.
  const agreedCents = legRow.offered_fee_cents ?? legRow.fee_cents;
  const { data: claimed, error } = await service
    .from("delivery_legs")
    .update({
      courier_id: user.id,
      status: "assigned",
      agreed_fee_cents: agreedCents,
    })
    .eq("id", id)
    .eq("status", "pending")
    .select("id")
    .limit(1);
  if (error || !claimed || claimed.length === 0) {
    return NextResponse.json(
      { error: "This delivery was already claimed." },
      { status: 409 }
    );
  }
  // Claiming at the offered fee beats every open bid on the leg —
  // and every counter-offer up waiting on the customer.
  await service
    .from("delivery_leg_bids")
    .update({ status: "lost" })
    .eq("leg_id", id)
    .eq("status", "open");
  await service
    .from("delivery_leg_bids")
    .update({ status: "lost" })
    .eq("leg_id", id)
    .eq("status", "counter_open");
  return NextResponse.json({ ok: true, leg_id: id, agreed_fee_cents: agreedCents });
}
