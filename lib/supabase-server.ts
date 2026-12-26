import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isSupabaseConfigured, supabaseAnonKey, supabaseUrl } from "./supabase-client";

/**
 * Server-only Supabase helpers (this file imports "next/headers").
 * Never import this file from a client component — use
 * lib/supabase-client.ts there.
 */

export { isSupabaseConfigured };

/** Server-side client (reads/writes auth cookies). Returns null when unconfigured. */
export async function getServerSupabase(): Promise<SupabaseClient | null> {
  if (!isSupabaseConfigured()) return null;
  const cookieStore = await cookies();
  return createServerClient(supabaseUrl(), supabaseAnonKey(), {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // Called from a Server Component — cookies can't be set there.
          // Middleware refreshes the session instead.
        }
      },
    },
  });
}

/** Server-side client with the service-role key (API routes only). */
export function getServiceSupabase(): SupabaseClient | null {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey || !process.env.NEXT_PUBLIC_SUPABASE_URL) return null;
  return createServerClient(supabaseUrl(), serviceKey, {
    cookies: { getAll: () => [], setAll: () => {} },
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

/** The signed-in user (server). Null when unconfigured or signed out. */
export async function getCurrentUser() {
  const supabase = await getServerSupabase();
  if (!supabase) return null;
  const { data } = await supabase.auth.getUser();
  return data.user;
}

/** The signed-in user's profile row (server). Null when unconfigured/signed out. */
export async function getCurrentProfile() {
  const supabase = await getServerSupabase();
  const user = await getCurrentUser();
  if (!supabase || !user) return null;
  const { data } = await supabase
    .from("profiles")
    .select(
      "id, username, display_name, avatar_url, bio, location, cover_url, show_real_name, profile_public, stripe_onboarding_complete, completed_deals_count, created_at"
    )
    .eq("id", user.id)
    .single();
  return data;
}
