import { NextResponse } from "next/server";
import { getStripe, isStripeConfigured } from "@/lib/stripe";
import {
  getCurrentUser,
  getServiceSupabase,
  isSupabaseConfigured,
} from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

/**
 * POST /api/stripe/onboarding — start (or resume) Stripe Connect
 * Express onboarding for the signed-in seller.
 *
 * Creates a Connect Express account on first use and stores its id
 * on the seller's profile, then returns an onboarding link to send
 * the seller to. Stripe sends them back to
 * /api/stripe/onboarding/return, which marks onboarding complete
 * once the account can take charges. Returns { url }.
 */
export async function POST(request: Request) {
  const stripe = getStripe();
  if (!isStripeConfigured() || !stripe) {
    return NextResponse.json(
      {
        error:
          "Payments aren't connected yet. Add your Stripe keys (see SETUP.md) to enable seller onboarding.",
      },
      { status: 503 }
    );
  }
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase isn't connected yet." },
      { status: 503 }
    );
  }
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sign in to set up payments." },
      { status: 401 }
    );
  }
  const service = getServiceSupabase();
  if (!service) {
    return NextResponse.json(
      { error: "Supabase isn't configured." },
      { status: 503 }
    );
  }

  const { data: profile } = await service
    .from("profiles")
    .select("stripe_account_id")
    .eq("id", user.id)
    .single();

  let accountId = (
    profile as { stripe_account_id?: string | null } | null
  )?.stripe_account_id;

  if (!accountId) {
    let account;
    try {
      account = await stripe.accounts.create({
        type: "express",
        country: "US",
        email: user.email ?? undefined,
        capabilities: {
          card_payments: { requested: true },
          transfers: { requested: true },
        },
        // MANUAL payouts (Phase 2b): the platform decides when the
        // seller's money moves — on shipment for trusted sellers,
        // on completion for everyone else (see lib/payouts.ts).
        // With automatic payouts Stripe would send the money on its
        // own schedule and ONIT couldn't keep the "paid on shipment"
        // promise. Accounts created before this change keep their
        // automatic schedule; switch them in the Stripe Dashboard
        // (Connect → the account → Payout settings) if needed.
        settings: {
          payouts: { schedule: { interval: "manual" } },
        },
      });
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error
              ? `Couldn't create your Stripe account: ${err.message}`
              : "Couldn't create your Stripe account.",
        },
        { status: 500 }
      );
    }
    accountId = account.id;
    await service
      .from("profiles")
      .update({ stripe_account_id: accountId })
      .eq("id", user.id);
  }

  const origin = new URL(request.url).origin;
  let link;
  try {
    link = await stripe.accountLinks.create({
      account: accountId,
      refresh_url: `${origin}/dashboard?onboarding=refresh`,
      return_url: `${origin}/api/stripe/onboarding/return`,
      type: "account_onboarding",
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Couldn't start onboarding: ${err.message}`
            : "Couldn't start onboarding.",
      },
      { status: 500 }
    );
  }

  return NextResponse.json({ url: link.url });
}
