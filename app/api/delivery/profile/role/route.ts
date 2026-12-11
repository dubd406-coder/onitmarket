import { NextResponse } from "next/server";
import {
  getCurrentUser,
  getServiceSupabase,
} from "@/lib/supabase-server";
import { deliveryTablesReady, DELIVERY_SETUP_MESSAGE } from "@/lib/delivery-server";

export const dynamic = "force-dynamic";

/**
 * POST /api/delivery/profile/role — switch the signed-in user's role.
 * Body: { role: "customer" | "partner" | "courier" }.
 *
 * Used by the courier page ("Become a courier") and the partner
 * onboarding page. Admin can't be self-assigned. A partner who
 * owns a place can't drop the partner role from here (their place
 * still needs them) — they can still order and deliver as well.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  }
  let body: { role?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const role = body.role;
  if (role !== "customer" && role !== "partner" && role !== "courier") {
    return NextResponse.json({ error: "Pick a valid role." }, { status: 400 });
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
  if (role === "customer") {
    const { data: places } = await service
      .from("delivery_partners")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", user.id);
    if (places !== null && (places as unknown[]).length > 0) {
      return NextResponse.json(
        {
          error:
            "You own a place on OnIt Express, so your role stays partner. You can still order and deliver.",
        },
        { status: 400 }
      );
    }
  }
  const { data: existing } = await service
    .from("profiles")
    .select("role, roles")
    .eq("id", user.id)
    .single();
  const prev = existing as { role?: string; roles?: string[] } | null;
  const roles = Array.from(
    new Set([...(prev?.roles ?? []), ...(prev?.role ? [prev.role] : []), role])
  );
  const { error } = await service
    .from("profiles")
    .update({ role, roles })
    .eq("id", user.id);
  if (error) {
    return NextResponse.json(
      { error: error.message ?? "Couldn't update your role." },
      { status: 500 }
    );
  }
  return NextResponse.json({ ok: true, role });
}
