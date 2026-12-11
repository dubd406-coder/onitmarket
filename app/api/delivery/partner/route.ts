import { NextResponse } from "next/server";
import {
  getCurrentUser,
  getServiceSupabase,
} from "@/lib/supabase-server";
import { deliveryTablesReady, DELIVERY_SETUP_MESSAGE } from "@/lib/delivery-server";

export const dynamic = "force-dynamic";

const CATEGORIES = ["restaurants", "groceries", "household", "hardware", "auto-parts"];

/**
 * POST /api/delivery/partner — create or update the signed-in user's place.
 * Body: { id? (update), name, category, description, address, city,
 * hours, delivery_radius_miles, is_active, no_own_delivery }.
 *
 * no_own_delivery is the attestation: this place does NOT offer its
 * own delivery, which is what makes it eligible for OnIt Express.
 * Creating a place also upgrades the user's role to "partner".
 */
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

  const name = String(body.name ?? "").trim();
  const category = String(body.category ?? "");
  const noOwnDelivery = body.no_own_delivery === true;
  if (!name) {
    return NextResponse.json(
      { error: "Give your place a name." },
      { status: 400 }
    );
  }
  if (!CATEGORIES.includes(category)) {
    return NextResponse.json(
      { error: "Pick a valid category." },
      { status: 400 }
    );
  }
  if (!noOwnDelivery) {
    return NextResponse.json(
      {
        error:
          "OnIt Express is only for places that don't offer their own delivery — please confirm that to continue.",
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
  if (!(await deliveryTablesReady(service))) {
    return NextResponse.json(
      { error: DELIVERY_SETUP_MESSAGE },
      { status: 503 }
    );
  }

  const values = {
    owner_id: user.id,
    name,
    category,
    description: String(body.description ?? "").trim() || null,
    address: String(body.address ?? "").trim() || null,
    city: String(body.city ?? "").trim() || null,
    hours: String(body.hours ?? "").trim() || null,
    delivery_radius_miles:
      body.delivery_radius_miles === "" || body.delivery_radius_miles == null
        ? null
        : Math.max(1, Math.floor(Number(body.delivery_radius_miles) || 8)),
    is_active: body.is_active !== false,
    no_own_delivery: true,
  };

  const id = String(body.id ?? "");
  let result;
  if (id) {
    // Update — only the owner may edit their own place.
    const { data: existing } = await service
      .from("delivery_partners")
      .select("id, owner_id")
      .eq("id", id)
      .single();
    if (!existing || (existing as { owner_id: string }).owner_id !== user.id) {
      return NextResponse.json(
        { error: "Place not found." },
        { status: 404 }
      );
    }
    result = await service
      .from("delivery_partners")
      .update(values)
      .eq("id", id)
      .select("id")
      .single();
  } else {
    result = await service
      .from("delivery_partners")
      .insert(values)
      .select("id")
      .single();
  }
  if (result.error || !result.data) {
    return NextResponse.json(
      { error: result.error?.message ?? "Couldn't save the place." },
      { status: 500 }
    );
  }

  // Listing a place makes you a partner (without dropping any
  // courier role — one account can be customer, partner, courier).
  const { data: existingProfile } = await service
    .from("profiles")
    .select("role, roles")
    .eq("id", user.id)
    .single();
  const prevProfile = existingProfile as {
    role?: string;
    roles?: string[];
  } | null;
  const roles = Array.from(
    new Set([
      ...(prevProfile?.roles ?? []),
      ...(prevProfile?.role ? [prevProfile.role] : []),
      "partner",
    ])
  );
  await service
    .from("profiles")
    .update({ role: "partner", roles })
    .eq("id", user.id);

  return NextResponse.json({ partner_id: (result.data as { id: string }).id });
}
