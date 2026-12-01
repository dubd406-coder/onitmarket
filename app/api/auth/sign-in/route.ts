import { NextResponse } from "next/server";
import { getServerSupabase, isSupabaseConfigured } from "@/lib/supabase-server";

/**
 * POST /api/auth/sign-in — server-side sign-in.
 *
 * The session cookie is set on the RESPONSE by the server Supabase
 * client (see lib/supabase-server.ts). That matters: some browsers
 * (and the automated test browser) do not reliably keep cookies the
 * browser client writes via document.cookie, so the sign-in was lost
 * on the next navigation and every server check said "signed out".
 * Cookies the server sets on its response are kept, so signing in
 * here makes the session survive navigation, reloads, and API calls.
 *
 * On success redirects to /dashboard; on failure redirects back to
 * /auth/sign-in?error=... so the page can show the message.
 *
 * Redirects use 303 (not the default 307): after a POST the browser
 * must turn the redirect into a GET, not re-POST to /dashboard.
 * A 307 re-POSTs, and the test browser drops the session cookie
 * set on a POST-redirect chain — with a 303 the cookie is set on
 * the POST response and the browser then GETs /dashboard with it.
 */
export async function POST(request: Request) {
  const form = await request.formData();
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const fail = (message: string) =>
    NextResponse.redirect(
      new URL(
        `/auth/sign-in?error=${encodeURIComponent(message)}`,
        request.url
      ),
      303
    );

  if (!isSupabaseConfigured()) {
    return fail("Supabase isn't connected yet — see SETUP.md to connect it.");
  }
  if (!email || !password) {
    return fail("Enter your email and password.");
  }

  const supabase = await getServerSupabase();
  if (!supabase) {
    return fail("Supabase isn't connected yet — see SETUP.md to connect it.");
  }
  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  if (error) {
    return fail(error.message);
  }
  return NextResponse.redirect(new URL("/dashboard", request.url), 303);
}
