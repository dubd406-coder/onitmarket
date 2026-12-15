import { NextResponse } from "next/server";
import { getServiceSupabase, getServerSupabase, isSupabaseConfigured } from "@/lib/supabase-server";

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Not connected yet." }, { status: 503 });
  }
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const business = String(body.business_name ?? "").trim();
  const email = String(body.email ?? "").trim().toLowerCase();
  if (!business || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Business name and valid email required." }, { status: 400 });
  }
  const supabase = getServiceSupabase() ?? (await getServerSupabase());
  if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });
  const { error } = await supabase.from("partner_leads").insert({
    business_name: business,
    category: String(body.category ?? "") || null,
    delivery_mode: String(body.delivery_mode ?? "") || null,
    contact_name: String(body.contact_name ?? "") || null,
    email,
    phone: String(body.phone ?? "") || null,
    city: String(body.city ?? "") || null,
    message: String(body.message ?? "") || null,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
