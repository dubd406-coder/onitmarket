import { isSupabaseConfigured } from "@/lib/supabase-client";

/**
 * Shown on every page until Supabase is connected.
 * Renders nothing once env vars are present.
 */
export default function SetupNotice() {
  if (isSupabaseConfigured()) return null;
  return (
    <div className="setup-notice">
      <div className="wrap">
        <strong>Demo mode:</strong> Supabase isn&apos;t connected yet, so
        you&apos;re seeing sample listings and sign-in is disabled. Follow{" "}
        <strong>SETUP.md</strong> in the project root to connect the real
        backend.
      </div>
    </div>
  );
}
