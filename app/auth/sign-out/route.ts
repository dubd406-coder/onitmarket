import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase-server";

/**
 * POST /auth/sign-out — signs the user out and returns to the homepage.
 *
 * Sign-out is POST-only on purpose (Dec 1, 2026): a GET handler here
 * caused a real production bug — Next.js prefetches visible <Link>s,
 * so the dashboard's sign-out link was prefetched in the background
 * and signed the user out seconds after the dashboard rendered.
 * A plain <a> stopped the prefetch, but any GET (prefetch, crawler,
 * accidental navigation) must never be able to sign anyone out.
 * The dashboard uses a POST form for this route.
 */
export async function POST(request: Request) {
  const supabase = await getServerSupabase();
  if (supabase) {
    await supabase.auth.signOut();
  }
  return NextResponse.redirect(new URL("/", request.url));
}

/**
 * GET /auth/sign-out — deliberately does NOT sign anyone out.
 * Just sends the visitor home, session untouched.
 */
export async function GET(request: Request) {
  return NextResponse.redirect(new URL("/", request.url));
}
