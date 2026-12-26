import type { SupabaseClient } from "@supabase/supabase-js";
import { usernameIlikePattern } from "./username";

/**
 * Server-side username availability check against public.profiles
 * (case-insensitive exact match). Returns true when free, false when
 * taken, and null when the check itself failed — callers decide
 * whether to block or proceed. Usernames are public identity, so
 * this reveals nothing private.
 */
export async function isUsernameAvailable(
  supabase: SupabaseClient,
  normalized: string
): Promise<boolean | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select("username")
    .ilike("username", usernameIlikePattern(normalized))
    .limit(1);
  if (error) {
    console.error("username availability check failed:", error.message);
    return null;
  }
  return !data || data.length === 0;
}
