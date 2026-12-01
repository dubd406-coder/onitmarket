"use client";

import { getBrowserSupabase } from "@/lib/supabase-client";

/** "Continue with Google" button (OAuth still goes through the browser client; the callback sets the session server-side). */
export default function GoogleSignInButton() {
  async function signInWithGoogle() {
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
  }

  return (
    <button
      className="btn ghost"
      type="button"
      onClick={signInWithGoogle}
      style={{ width: "100%" }}
    >
      Continue with Google
    </button>
  );
}
