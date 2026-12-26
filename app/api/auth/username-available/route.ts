import { NextResponse } from "next/server";
import { getServerSupabase, isSupabaseConfigured } from "@/lib/supabase-server";
import { normalizeUsername, usernameError } from "@/lib/username";
import { isUsernameAvailable } from "@/lib/username-server";

export const dynamic = "force-dynamic";

/**
 * GET /api/auth/username-available?username=... — inline feedback for
 * the sign-up form. Normalizes the same way sign-up does, so what the
 * user sees checked is what would be stored. The sign-up route
 * re-checks server-side before creating the account.
 */
export async function GET(request: Request) {
  const raw = new URL(request.url).searchParams.get("username") ?? "";
  const normalized = normalizeUsername(raw);
  const error = usernameError(normalized);
  if (error) {
    return NextResponse.json({ available: false, normalized, error });
  }
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ available: false, normalized, error: "unconfigured" });
  }
  const supabase = await getServerSupabase();
  if (!supabase) {
    return NextResponse.json({ available: false, normalized, error: "unconfigured" });
  }
  const available = await isUsernameAvailable(supabase, normalized);
  if (available === null) {
    // Check failed — don't claim taken; the sign-up route re-checks.
    return NextResponse.json({ available: false, normalized, error: "check_failed" });
  }
  return NextResponse.json({ available, normalized });
}
