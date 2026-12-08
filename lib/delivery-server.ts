import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Server-only delivery helpers shared by the delivery API routes.
 *
 * The delivery tables don't exist until migration 010 is run in
 * the Market Supabase project. Routes that need those tables probe
 * for them first and answer with a clear "setting up" message
 * (503) instead of surfacing a raw database error or a 500.
 */

export const DELIVERY_SETUP_MESSAGE =
  "Delivery is setting up — check back soon.";

/** True when the delivery_* tables exist and are queryable. */
export async function deliveryTablesReady(
  service: SupabaseClient
): Promise<boolean> {
  const { error } = await service
    .from("delivery_partners")
    .select("id", { count: "exact", head: true })
    .limit(1);
  return !error;
}
