"use client";

import { getBrowserSupabase } from "@/lib/supabase-client";

/** "Continue with Google" button (OAuth still goes through the browser client; the callback sets the session server-side). */
export default function GoogleSignInButton() {
  // Hidden until the Google provider is enabled in Supabase Auth
  // (set NEXT_PUBLIC_GOOGLE_AUTH_ENABLED=true then). A button that
  // errors is worse than no button.
  if (process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED !== "true") return null;
  async function signInWithGoogle() {
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
  }

  return (
    <>
      <div className="divider">or</div>
      <button
      className="btn ghost"
      type="button"
      onClick={signInWithGoogle}
      style={{ width: "100%" }}
    >
        Continue with Google
      </button>
    </>
  );
}
