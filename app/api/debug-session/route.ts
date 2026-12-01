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
  const res = NextResponse.json({
    host: new URL(request.url).host,
    cookieNames: names,
    hasSupabaseAuthCookie: names.some((n) => n.startsWith("sb-")),
    sawTestCookie: names.includes("onit-diag"),
    user: user ? { id: user.id, email: user.email } : null,
  });
  // Test cookie: tells us whether this browser accepts cookies the
  // SERVER sets (Set-Cookie response header) as opposed to cookies
  // the browser client writes via document.cookie. If the browser
  // sends onit-diag back on the next visit, server-side sign-in
  // (which sets the session cookie on the response) will work here.
  res.cookies.set("onit-diag", "1", {
    path: "/",
    maxAge: 3600,
    sameSite: "lax",
  });
  return res;
}
