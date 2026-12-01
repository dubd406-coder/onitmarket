import { NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe";
import {
  getCurrentUser,
  getServiceSupabase,
} from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

/**
 * GET /api/stripe/onboarding/return — Stripe sends the seller back
 * here after Connect Express onboarding. We retrieve the account and
 * mark onboarding complete on their profile once Stripe says the
 * account can take charges, then send them to the dashboard.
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
    account = await stripe.accounts.retrieve(accountId);
  } catch {
    return dashboard("onboarding=error");
  }

  if (account.charges_enabled) {
    await service
      .from("profiles")
      .update({ stripe_onboarding_complete: true })
      .eq("id", user.id);
    return dashboard("onboarding=complete");
  }
  return dashboard("onboarding=incomplete");
}
