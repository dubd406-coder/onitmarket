import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase-server";

/**
 * GET /auth/callback — handles the OAuth and email-confirmation redirect.
 * Exchanges the `code` for a session, makes sure a profile row exists,
 * then sends the user to their dashboard.
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/dashboard";

  if (code) {
    const supabase = await getServerSupabase();
    if (supabase) {
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error && data.user) {
        // The DB trigger usually creates the profile; upsert as a backstop
        // (e.g. for Google sign-ins, where the username comes from email).
        // The username is the only name ever shown on the site — never
        // the real name from Google. Only the username goes in here.
        const username = (
          (data.user.user_metadata?.username as string | undefined) ??
          data.user.email?.split("@")[0] ??
          `user-${data.user.id.slice(0, 8)}`
        )
          .toLowerCase()
          .replace(/[^a-z0-9_]/g, "_");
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
