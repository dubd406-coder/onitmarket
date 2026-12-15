import { NextResponse } from "next/server";
import { getServiceSupabase, getServerSupabase, isSupabaseConfigured } from "@/lib/supabase-server";

/**
 * POST /api/waitlist — saves an email to the waitlist table.
 * Uses the service-role key when set (server-side only); otherwise the
 * anon key with the RLS insert policy from schema.sql.
 */
export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase isn't connected yet. Follow SETUP.md to connect it, then try again." },
      { status: 503 }
    );
  }

  let email: string;
  let source = "landing";
  try {
    const body = await request.json();
    email = String(body.email ?? "").trim().toLowerCase();
    const allowed = ["landing", "pass", "giveaway", "card"];
    if (allowed.includes(String(body.source))) source = String(body.source);
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
  }

  const supabase =
    getServiceSupabase() ?? (await getServerSupabase());
  if (!supabase) {
    return NextResponse.json({ error: "Supabase isn't configured." }, { status: 503 });
  }

  const { error } = await supabase
    .from("waitlist")
    .upsert({ email, source }, { onConflict: "email" });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
