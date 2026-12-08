import { NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe";
import {
  getCurrentUser,
  getServiceSupabase,
} from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

/**
 * GET /api/delivery/stripe/onboarding/return — Stripe sends the user back
 * here after Connect onboarding (Accounts v2). We retrieve the v2
 * account and mark onboarding complete on their profile only once
 * the account is actually ready:
 *   - no requirements currently due or past due
 *     (requirements.entries[].minimum_deadline.status), and
 *   - the Recipient capabilities the marketplace needs are active:
 *     stripe_balance.stripe_transfers (receive transfers) and
 *     stripe_balance.payouts (pay the recipient's bank).
 * If the account isn't ready yet we send the user back WITHOUT
 * marking it complete — they can resume onboarding later. Never
 * marked complete optimistically.
 *
 * Partners land back on /partner, couriers on /courier.
 */
export async function GET(request: Request) {
  const fallback = (params: string) =>
    NextResponse.redirect(new URL(`/partner?${params}`, request.url));
  const stripe = getStripe();
  const service = getServiceSupabase();
  const user = await getCurrentUser();
  if (!stripe || !service || !user) {
    return fallback("onboarding=error");
  }

  const { data: profile } = await service
    .from("profiles")
    .select("stripe_account_id, role")
    .eq("id", user.id)
    .single();
  const profileRow = profile as {
    stripe_account_id?: string | null;
    role?: string | null;
  } | null;
  const accountId = profileRow?.stripe_account_id;
  if (!accountId) {
    return fallback("onboarding=error");
  }
  const dashboard = (params: string) =>
    NextResponse.redirect(
      new URL(
        `${profileRow?.role === "courier" ? "/delivery/courier" : "/delivery/partner"}?${params}`,
        request.url
      )
    );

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
    // Keep the partner row in sync too, if the user owns a place.
    await service
      .from("delivery_partners")
      .update({
        stripe_account_id: accountId,
        stripe_onboarding_complete: true,
      })
      .eq("owner_id", user.id);
    return dashboard("onboarding=complete");
  }
  return dashboard("onboarding=incomplete");
}
