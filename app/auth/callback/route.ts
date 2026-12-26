import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase-server";
import { normalizeUsername, USERNAME_MAX } from "@/lib/username";

/**
 * GET /auth/callback — handles the OAuth and email-confirmation redirect.
 * Exchanges the `code` for a session, makes sure a profile row exists,
 * then sends the user to their dashboard.
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const rawNext = searchParams.get("next") ?? "/dashboard";
  // Only same-site paths — never an open redirect off the callback.
  const next =
    rawNext.startsWith("/") && !rawNext.startsWith("//")
      ? rawNext
      : "/dashboard";

  if (code) {
    const supabase = await getServerSupabase();
    if (supabase) {
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error && data.user) {
        // The DB trigger usually creates the profile; upsert as a backstop
        // (e.g. for Google sign-ins, where the username comes from email).
        // The username is the only name ever shown on the site — never
        // the real name from Google. Only the username goes in here.
        const username =
          normalizeUsername(
            (data.user.user_metadata?.username as string | undefined) ??
              data.user.email?.split("@")[0] ??
              ""
          ).slice(0, USERNAME_MAX) || `user_${data.user.id.slice(0, 8)}`;
        await supabase.from("profiles").upsert(
          {
            id: data.user.id,
            username,
            display_name: username,
            avatar_url:
              (data.user.user_metadata?.avatar_url as string | undefined) ??
              null,
          },
          { onConflict: "id" }
        );
      }
    }
  }

  return NextResponse.redirect(`${origin}${next}`);
}
