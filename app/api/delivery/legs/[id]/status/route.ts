import { NextResponse } from "next/server";
import {
  getCurrentUser,
  getServiceSupabase,
} from "@/lib/supabase-server";
import { deliveryTablesReady, DELIVERY_SETUP_MESSAGE } from "@/lib/delivery-server";
import { recordLegPayouts } from "@/lib/delivery-payouts";

export const dynamic = "force-dynamic";

/**
 * POST /api/delivery/legs/[id]/status — the assigned courier moves their leg:
 * assigned → picked_up → delivered.
 *
 * Side effects on delivery:
 *   * the leg's payouts are recorded (partner: menu-price subtotal
 *     for their leg; courier: their share of the leg's total on
 *     the delivery — the agreed delivery amount plus any tip)
 *     — see lib/payouts.ts. Nothing is paid out automatically;
 *     are released via POST /api/delivery/payouts/[id]/release once the
 *     recipient has finished Connect onboarding.
 *   * when every leg of the order is delivered, the order itself
 *     becomes "delivered"; when the first leg is picked up, the
 *     order becomes "picked_up".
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
  let body: { status?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const next = body.status;
  if (next !== "picked_up" && next !== "delivered") {
    return NextResponse.json(
      { error: "That status change isn't allowed here." },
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
  if (!(await deliveryTablesReady(service))) {
    return NextResponse.json(
      { error: DELIVERY_SETUP_MESSAGE },
      { status: 503 }
    );
  }

  const { data: leg } = await service
    .from("delivery_legs")
    .select("id, status, order_id, partner_id, courier_id, fee_cents, offered_fee_cents, agreed_fee_cents, tip_cents")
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
    partner_id: string;
    courier_id: string | null;
    fee_cents: number;
    offered_fee_cents: number | null;
    agreed_fee_cents: number | null;
    tip_cents: number | null;
  };
  if (legRow.courier_id !== user.id) {
    return NextResponse.json(
      { error: "This delivery isn't assigned to you." },
      { status: 403 }
    );
  }
  const allowed: Record<string, string[]> = {
    assigned: ["picked_up"],
    picked_up: ["delivered"],
  };
  if (!(allowed[legRow.status] ?? []).includes(next)) {
    return NextResponse.json(
      {
        error: `Can't move a delivery from "${legRow.status}" to "${next}".`,
      },
      { status: 400 }
    );
  }

  const update: Record<string, unknown> = { status: next };
  if (next === "picked_up") update.picked_up_at = new Date().toISOString();
  if (next === "delivered") update.delivered_at = new Date().toISOString();

  const { error } = await service
    .from("delivery_legs")
    .update(update)
    .eq("id", id)
    .eq("status", legRow.status);
  if (error) {
    return NextResponse.json(
      { error: error.message ?? "Couldn't update the delivery." },
      { status: 500 }
    );
  }

  // Keep the order's status in step with its legs.
  const { data: legs } = await service
    .from("delivery_legs")
    .select("id, status")
    .eq("order_id", legRow.order_id);
  const legStatuses = ((legs as { status: string }[] | null) ?? []).map(
    (l) => l.status
  );
  if (next === "picked_up") {
    await service
      .from("delivery_orders")
      .update({ status: "picked_up" })
      .eq("id", legRow.order_id)
      .in("status", ["ready", "preparing", "accepted", "placed"]);
  }
  if (next === "delivered") {
    if (legStatuses.length > 0 && legStatuses.every((s) => s === "delivered")) {
      await service
        .from("delivery_orders")
        .update({ status: "delivered" })
        .eq("id", legRow.order_id)
        .neq("status", "delivered");
    }

    // Record what this leg owes: the partner's menu-price subtotal
    // for the leg, and the courier's share of the agreed delivery
    // amount plus any tip (the offered fee, or a lower winning bid).
    const { data: items } = await service
      .from("delivery_order_items")
      .select("price_cents, quantity")
      .eq("order_id", legRow.order_id)
      .eq("partner_id", legRow.partner_id);
    const partnerSubtotal = ((items as { price_cents: number; quantity: number }[] | null) ?? []).reduce(
      (sum, item) => sum + item.price_cents * item.quantity,
      0
    );
    const { data: partner } = await service
      .from("delivery_partners")
      .select("owner_id")
      .eq("id", legRow.partner_id)
      .single();
    if (partner) {
      await recordLegPayouts(service, {
        leg_id: legRow.id,
        order_id: legRow.order_id,
        partner_id: legRow.partner_id,
        partner_owner_id: (partner as { owner_id: string }).owner_id,
        partner_subtotal_cents: partnerSubtotal,
        courier_id: legRow.courier_id,
        agreed_fee_cents:
          legRow.agreed_fee_cents ?? legRow.offered_fee_cents ?? legRow.fee_cents,
        tip_cents: legRow.tip_cents ?? 0,
      });
    }
  }

  return NextResponse.json({ ok: true, status: next });
}
