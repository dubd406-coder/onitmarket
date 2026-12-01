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
  const url = new URL(request.url);
  const cookieHeader = request.headers.get("cookie") ?? "";
  const names = cookieHeader
    .split(";")
    .map((c) => c.trim().split("=")[0])
    .filter(Boolean);
  const user = await getCurrentUser();

  // ?redir=1 — sets onit-diag and 307-redirects to the plain endpoint.
  // Tests whether this browser keeps a cookie set on a REDIRECT
  // response (the sign-in route sets the session cookie on a 307).
  if (url.searchParams.get("redir") === "1") {
    const res = NextResponse.redirect(new URL("/api/debug-session", url));
    res.cookies.set("onit-diag", "1", {
      path: "/",
      maxAge: 3600,
      sameSite: "lax",
    });
    return res;
  }

  const res = NextResponse.json({
    host: url.host,
    cookieNames: names,
    hasSupabaseAuthCookie: names.some((n) => n.startsWith("sb-")),
    sawTestCookie: names.includes("onit-diag"),
    sawBigCookie: names.includes("onit-big"),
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
  // ?fakesession=1 — sets a cookie with the EXACT name, value shape
  // (base64- + ~2671 base64url chars) and attributes (Max-Age 400d,
  // SameSite lax) of the real Supabase session cookie, but a fake
  // value. Tests whether the BROWSER stores that specific cookie.
  // If it comes back, the cookie itself is fine and the problem is
  // in the sign-in flow; if not, the cookie's name/value/Max-Age is
  // what the browser rejects.
  if (url.searchParams.get("fakesession") === "1") {
    const fakeValue =
      "base64-" +
      Buffer.from(JSON.stringify({ fake: "x".repeat(1900) })).toString(
        "base64url"
      );
    res.cookies.set("sb-vwbetrlwhbxzckemlbxe-auth-token", fakeValue, {
      path: "/",
      maxAge: 34560000,
      sameSite: "lax",
    });
  }
  return res;
}
