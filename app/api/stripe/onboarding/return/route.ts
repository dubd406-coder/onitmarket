import { NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe";
import {
  getCurrentUser,
  getServiceSupabase,
} from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

/**
 * GET /api/stripe/onboarding/return — Stripe sends the seller back
 * here after Connect onboarding (Accounts v2). We retrieve the v2
 * account and mark onboarding complete on their profile only once
 * the account is actually ready:
 *   - no requirements currently due or past due
 *     (requirements.entries[].minimum_deadline.status), and
 *   - the Recipient capabilities the marketplace needs are active:
 *     stripe_balance.stripe_transfers (receive destination charges)
 *     and stripe_balance.payouts (pay the seller's bank).
 * If the account isn't ready yet we send the seller back to the
 * dashboard WITHOUT marking it complete — they can resume onboarding
 * later. Never marked complete optimistically.
 */
export async function GET(request: Request) {
  const dashboard = (params: string) =>
    NextResponse.redirect(new URL(`/dashboard?${params}`, request.url));
  const stripe = getStripe();
  const service = getServiceSupabase();
  const user = await getCurrentUser();
  if (!stripe || !service || !user) {
    return dashboard("onboarding=error");
  }

  const { data: profile } = await service
    .from("profiles")
    .select("stripe_account_id")
    .eq("id", user.id)
    .single();
  const accountId = (
    profile as { stripe_account_id?: string | null } | null
  )?.stripe_account_id;
  if (!accountId) {
    return dashboard("onboarding=error");
  }

  let account;
  try {
    account = await stripe.v2.core.accounts.retrieve(accountId, {
      include: ["requirements", "configuration.recipient"],
    });
  } catch {
    return dashboard("onboarding=error");
  }

  // Requirements are clear when nothing is currently due or past
  // due. A fresh account has past-due entries (identity, bank
  // account, business details); a finished onboarding leaves them
  // empty or eventually due.
  const requirementsClear = (account.requirements?.entries ?? []).every(
    (entry) =>
      entry.minimum_deadline.status !== "currently_due" &&
      entry.minimum_deadline.status !== "past_due"
  );
  const stripeBalance =
    account.configuration?.recipient?.capabilities?.stripe_balance;
  const transfersActive =
    stripeBalance?.stripe_transfers?.status === "active";
  const payoutsActive = stripeBalance?.payouts?.status === "active";

  if (requirementsClear && transfersActive && payoutsActive) {
    await service
      .from("profiles")
      .update({ stripe_onboarding_complete: true })
      .eq("id", user.id);
    return dashboard("onboarding=complete");
  }
  return dashboard("onboarding=incomplete");
}
