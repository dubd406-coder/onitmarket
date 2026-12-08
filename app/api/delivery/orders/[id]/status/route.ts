import { NextResponse } from "next/server";
import {
  getCurrentUser,
  getServiceSupabase,
} from "@/lib/supabase-server";
import { deliveryTablesReady, DELIVERY_SETUP_MESSAGE } from "@/lib/delivery-server";
import { resolveBidsForOrder } from "@/lib/delivery-bidding";
import type { DeliveryOrderStatus } from "@/lib/delivery-types";

export const dynamic = "force-dynamic";

/**
 * POST /api/delivery/orders/[id]/status — partner moves their order along:
 * placed → accepted → preparing → ready, or placed → cancelled
 * (decline). Only the owner of a place in the order may do this.
 *
 * The order status is the customer-facing timeline; legs move
 * separately (courier claims, picks up, delivers). When the last
 * leg is delivered the leg route marks the order delivered.
 */
const PARTNER_TRANSITIONS: Record<DeliveryOrderStatus, DeliveryOrderStatus[]> = {
  pending: [],
  placed: ["accepted", "cancelled"],
  accepted: ["preparing", "cancelled"],
  preparing: ["ready", "cancelled"],
  ready: [],
  picked_up: [],
  delivered: [],
  cancelled: [],
};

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
  const next = body.status as DeliveryOrderStatus;
  if (
    next !== "accepted" &&
    next !== "preparing" &&
    next !== "ready" &&
    next !== "cancelled"
  ) {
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

  // The order must include a place this user owns.
  const { data: order } = await service
    .from("delivery_orders")
    .select("id, status, order_items:delivery_order_items(partner_id, partner:delivery_partners(owner_id))")
    .eq("id", id)
    .single();
  if (!order) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }
  const orderRow = order as unknown as {
    id: string;
    status: DeliveryOrderStatus;
    order_items: { partner: { owner_id: string } | null }[];
  };
  const ownsPlace = orderRow.order_items.some(
    (item) => item.partner?.owner_id === user.id
  );
  if (!ownsPlace) {
    return NextResponse.json(
      { error: "This order isn't for your place." },
      { status: 403 }
    );
  }
  const allowed = PARTNER_TRANSITIONS[orderRow.status] ?? [];
  if (!allowed.includes(next)) {
    return NextResponse.json(
      {
        error: `Can't move an order from "${orderRow.status}" to "${next}".`,
      },
      { status: 400 }
    );
  }

  const { error } = await service
    .from("delivery_orders")
    .update({ status: next })
    .eq("id", id)
    .eq("status", orderRow.status);
  if (error) {
    return NextResponse.json(
      { error: error.message ?? "Couldn't update the order." },
      { status: 500 }
    );
  }

  // The food is ready — any still-pending leg with open bids goes
  // to its lowest bidder now (see lib/bidding.ts). Best-effort:
  // a leg that can't be assigned stays pending and claimable.
  if (next === "ready") {
    await resolveBidsForOrder(service, id);
  }

  return NextResponse.json({ ok: true, status: next });
}
