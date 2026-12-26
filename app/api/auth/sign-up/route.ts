import { NextResponse } from "next/server";
import { getServerSupabase, isSupabaseConfigured } from "@/lib/supabase-server";
import { normalizeUsername, usernameError } from "@/lib/username";
import { isUsernameAvailable } from "@/lib/username-server";

/**
 * POST /api/auth/sign-up — server-side sign-up (same reason as sign-in:
 * the session cookie is set on the response, so it survives
 * navigation — see app/auth/sign-in/route.ts).
 *
 * Phone-friendly by design: the username is normalized (capitals
 * lowered, spaces/hyphens become underscores) instead of rejected,
 * availability is checked before the account is created, and every
 * failure comes back as a plain-language message with the next step.
 * On success with a session redirects to /dashboard. When email
 * confirmation is on there is no session yet, so it redirects to
 * /auth/sign-up?sent=1&email=... and the page shows "check your
 * inbox". The confirmation email links back to this site's
 * /auth/callback via emailRedirectTo.
 */

/** Map raw Supabase auth errors to plain messages with a next step. */
function friendlyAuthError(message: string): string {
  const m = message.toLowerCase();
  if (
    m.includes("already registered") ||
    m.includes("already exists") ||
    m.includes("user already")
  ) {
    return "That email already has an account — tap “Sign in” below instead. Forgot the password? Use the reset link on the sign-in page.";
  }
  if (m.includes("password")) {
    return "That password won't work — use at least 8 characters, mixing letters and numbers.";
  }
  if (m.includes("rate limit") || m.includes("too many") || m.includes("over_email_send")) {
    return "Too many sign-up emails right now — wait a few minutes, then try again. If you already signed up, check your inbox (and spam) for the confirmation link.";
  }
  if (m.includes("invalid email") || m.includes("email address") && m.includes("invalid")) {
    return "That email doesn't look right — check for typos and try again.";
  }
  if (
    m.includes("duplicate") ||
    m.includes("unique") ||
    m.includes("profiles_username") ||
    m.includes("database error")
  ) {
    return "That username is taken — try another one.";
  }
  return `Sign-up didn't go through (${message}). Check your details and try again.`;
}

export async function POST(request: Request) {
  const form = await request.formData();
  const rawUsername = String(form.get("username") ?? "");
  const username = normalizeUsername(rawUsername);
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const origin = new URL(request.url).origin;
  const fail = (message: string) =>
    NextResponse.redirect(
      new URL(
        `/auth/sign-up?error=${encodeURIComponent(message)}` +
          `&username=${encodeURIComponent(rawUsername.trim())}` +
          `&email=${encodeURIComponent(email)}`,
        request.url
      ),
      303
    );

  if (!isSupabaseConfigured()) {
    return fail("Sign-up isn't connected yet — please try again shortly.");
  }
  const nameError = usernameError(username);
  if (nameError) {
    return fail(nameError);
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return fail("Enter a valid email — that's where your confirmation link goes.");
  }
  if (password.length < 8) {
    return fail("Password needs at least 8 characters.");
  }

  const supabase = await getServerSupabase();
  if (!supabase) {
    return fail("Sign-up isn't connected yet — please try again shortly.");
  }

  // Taken-username check BEFORE creating the auth user, so nobody
  // burns an email confirmation on a name they can't have. (The DB
  // trigger would otherwise silently append a random suffix.)
  const available = await isUsernameAvailable(supabase, username);
  if (available === false) {
    return fail(
      `That username is taken — “${username}” is already in use. Try another, like “${username}_406”.`
    );
  }

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { username },
      emailRedirectTo: `${origin}/auth/callback`,
    },
  });
  if (error) {
    return fail(friendlyAuthError(error.message));
  }
  // With email confirmation on, Supabase returns a user with no
  // identities when the email is already registered (so attackers
  // can't probe which emails exist). Tell the human plainly.
  if (data.user && (data.user.identities?.length ?? 0) === 0) {
    return fail(
      "That email already has an account — tap “Sign in” below instead. Forgot the password? Use the reset link on the sign-in page."
    );
  }
  // If email confirmation is on, there is no session yet — the profile
  // row is created by the database trigger when the user confirms.
  if (!data.session) {
    return NextResponse.redirect(
      new URL(
        `/auth/sign-up?sent=1&email=${encodeURIComponent(email)}` +
          `&username=${encodeURIComponent(username)}`,
        request.url
      ),
      303
    );
  }
  return NextResponse.redirect(new URL("/dashboard", request.url), 303);
}
