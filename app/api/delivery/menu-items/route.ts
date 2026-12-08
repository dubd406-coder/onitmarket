import { NextResponse } from "next/server";
import {
  getCurrentUser,
  getServiceSupabase,
} from "@/lib/supabase-server";
import { deliveryTablesReady, DELIVERY_SETUP_MESSAGE } from "@/lib/delivery-server";

export const dynamic = "force-dynamic";

/**
 * POST /api/delivery/menu-items — add a menu/catalog item to the signed-in
 * user's place. Body: { partner_id, name, description, price_cents,
 * category, is_available }.
 *
 * PATCH /api/delivery/menu-items — update one item (price, availability…).
 * Body: { id, ...fields }.
 *
 * DELETE /api/delivery/menu-items?id=… — remove one item.
 *
 * All three check that the caller owns the place. Prices are stored
 * in integer cents.
 */
async function ownsPartner(
  service: NonNullable<ReturnType<typeof getServiceSupabase>>,
  userId: string,
  partnerId: string
): Promise<boolean> {
  const { data } = await service
    .from("delivery_partners")
    .select("id")
    .eq("id", partnerId)
    .eq("owner_id", userId)
    .single();
  return Boolean(data);
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  }
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const partnerId = String(body.partner_id ?? "");
  const name = String(body.name ?? "").trim();
  const priceCents = Math.round(Number(body.price_cents));
  if (!partnerId || !name || !Number.isFinite(priceCents) || priceCents < 0) {
    return NextResponse.json(
      { error: "Name and a price (in cents) are required." },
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
  if (!(await ownsPartner(service, user.id, partnerId))) {
    return NextResponse.json(
      { error: "Place not found." },
      { status: 404 }
    );
  }
  const { data, error } = await service
    .from("delivery_menu_items")
    .insert({
      partner_id: partnerId,
      name,
      description: String(body.description ?? "").trim() || null,
      price_cents: priceCents,
      category: String(body.category ?? "").trim() || null,
      is_available: body.is_available !== false,
    })
    .select("id")
    .single();
  if (error || !data) {
    return NextResponse.json(
      { error: error?.message ?? "Couldn't add the item." },
      { status: 500 }
    );
  }
  return NextResponse.json({ item_id: (data as { id: string }).id });
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  }
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const id = String(body.id ?? "");
  if (!id) {
    return NextResponse.json({ error: "Missing item id." }, { status: 400 });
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
  const { data: item } = await service
    .from("delivery_menu_items")
    .select("id, partner_id")
    .eq("id", id)
    .single();
  if (!item) {
    return NextResponse.json({ error: "Item not found." }, { status: 404 });
  }
  if (
    !(await ownsPartner(
      service,
      user.id,
      (item as { partner_id: string }).partner_id
    ))
  ) {
    return NextResponse.json({ error: "Item not found." }, { status: 404 });
  }
  const update: Record<string, unknown> = {};
  if (body.name !== undefined) update.name = String(body.name).trim();
  if (body.description !== undefined)
    update.description = String(body.description).trim() || null;
  if (body.category !== undefined)
    update.category = String(body.category).trim() || null;
  if (body.price_cents !== undefined) {
    const priceCents = Math.round(Number(body.price_cents));
    if (!Number.isFinite(priceCents) || priceCents < 0) {
      return NextResponse.json(
        { error: "Price must be 0 or more cents." },
        { status: 400 }
      );
    }
    update.price_cents = priceCents;
  }
  if (body.is_available !== undefined)
    update.is_available = body.is_available === true;
  const { error } = await service
    .from("delivery_menu_items")
    .update(update)
    .eq("id", id);
  if (error) {
    return NextResponse.json(
      { error: error.message ?? "Couldn't update the item." },
      { status: 500 }
    );
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  }
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!id) {
    return NextResponse.json({ error: "Missing item id." }, { status: 400 });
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
  const { data: item } = await service
    .from("delivery_menu_items")
    .select("id, partner_id")
    .eq("id", id)
    .single();
  if (!item) {
    return NextResponse.json({ error: "Item not found." }, { status: 404 });
  }
  if (
    !(await ownsPartner(
      service,
      user.id,
      (item as { partner_id: string }).partner_id
    ))
  ) {
    return NextResponse.json({ error: "Item not found." }, { status: 404 });
  }
  const { error } = await service.from("delivery_menu_items").delete().eq("id", id);
  if (error) {
    return NextResponse.json(
      { error: error.message ?? "Couldn't delete the item." },
      { status: 500 }
    );
  }
  return NextResponse.json({ ok: true });
}
