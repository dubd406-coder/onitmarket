import { NextResponse } from "next/server";
import { getServerSupabase, isSupabaseConfigured } from "@/lib/supabase-server";

/**
 * POST /api/auth/sign-up — server-side sign-up (same reason as sign-in:
 * the session cookie is set on the response, so it survives
 * navigation — see app/auth/sign-in/route.ts).
 *
 * On success with a session redirects to /dashboard. When email
 * confirmation is on there is no session yet, so it redirects to
 * /auth/sign-up?sent=1&email=... and the page shows "check your
 * inbox". On failure redirects back with ?error=...
 */
export async function POST(request: Request) {
  const form = await request.formData();
  const username = String(form.get("username") ?? "")
    .trim()
    .toLowerCase();
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const fail = (message: string) =>
    NextResponse.redirect(
      new URL(
        `/auth/sign-up?error=${encodeURIComponent(message)}`,
        request.url
      ),
      303
    );

  if (!isSupabaseConfigured()) {
    return fail("Supabase isn't connected yet — see SETUP.md to connect it.");
  }
  if (!/^[a-z0-9_]{3,30}$/.test(username)) {
    return fail(
      "Username must be 3–30 characters: lowercase letters, numbers, and underscores only."
    );
  }
  if (!email || !password) {
    return fail("Enter an email and a password.");
  }

  const supabase = await getServerSupabase();
  if (!supabase) {
    return fail("Supabase isn't connected yet — see SETUP.md to connect it.");
  }
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { username } },
  });
  if (error) {
    return fail(error.message);
  }
  // If email confirmation is on, there is no session yet — the profile
  // row is created by the database trigger when the user confirms.
  if (!data.session) {
    return NextResponse.redirect(
      new URL(
        `/auth/sign-up?sent=1&email=${encodeURIComponent(email)}`,
        request.url
      ),
      303
    );
  }
  return NextResponse.redirect(new URL("/dashboard", request.url), 303);
}
