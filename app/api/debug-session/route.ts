import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/supabase-server";

/**
 * TEMPORARY diagnostic (Dec 1, 2026). DELETE before going live.
 * GET /api/debug-session — reports what auth state the server sees
 * for this request, without revealing any secret values.
 * Used to diagnose the browser sign-in session not reaching the
 * server on POST/reload (dashboard renders, then 401 on onboarding).
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const cookieHeader = request.headers.get("cookie") ?? "";
  const names = cookieHeader
    .split(";")
    .map((c) => c.trim().split("=")[0])
    .filter(Boolean);
  const user = await getCurrentUser();
  return NextResponse.json({
    host: new URL(request.url).host,
    cookieNames: names,
    hasSupabaseAuthCookie: names.some((n) => n.startsWith("sb-")),
    user: user ? { id: user.id, email: user.email } : null,
  });
}
