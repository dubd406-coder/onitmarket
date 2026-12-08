import { NextResponse } from "next/server";
import { getStripe, isStripeConfigured } from "@/lib/stripe";
import {
  getCurrentUser,
  getServiceSupabase,
} from "@/lib/supabase-server";
import { deliveryTablesReady, DELIVERY_SETUP_MESSAGE } from "@/lib/delivery-server";

export const dynamic = "force-dynamic";

/**
 * POST /api/delivery/stripe/onboarding — start (or resume) Stripe Connect
 * onboarding for the signed-in user (partner or courier).
 *
 * Uses Stripe Connect Accounts v2 (stripe.v2.core.accounts):
 * Stripe retired Accounts v1 for new Connect integrations, so
 * `stripe.accounts.create({ type: 'express' })` now fails. v2 ids
 * are still `acct_...`, so profiles.stripe_account_id is unchanged.
 *
 * The account is a RECIPIENT: the platform is the merchant of
 * record (it collects the payment at checkout) and the connected
 * account receives transfers of the recipient's share — the
 * partner's menu-price subtotal or the courier's delivery fee
 * (see POST /api/delivery/payouts/[id]/release). The Recipient
 * configuration with the `stripe_balance.stripe_transfers`
 * capability is what lets the account receive those transfers;
 * payouts are enabled when the recipient links a bank account
 * during onboarding. `dashboard: 'express'` keeps the
 * Express-style dashboard.
 *
 * MANUAL payouts: the platform decides when money moves (when a
 * payout is released, not on Stripe's schedule). The v2 API has no
 * payout-schedule field, but the v1 accounts update still works on
 * v2 accounts, so right after creating the account we set
 * `settings.payouts.schedule.interval = 'manual'` through it
 * (verified against a v2 test account by ONIT Market, Dec 2026).
 * If that update ever fails it is logged, not fatal — set the
 * schedule in the Stripe Dashboard instead (Connect → the account
 * → Payout settings).
 *
 * The same flow serves partners AND couriers — the profile's role
 * decides what the payouts are for, not the Stripe account.
 *
 * Returns { url } — an Account Link to Stripe's hosted onboarding.
 * Stripe sends the user back to /api/delivery/stripe/onboarding/return,
 * which marks onboarding complete once the account is ready.
 */
export async function POST(request: Request) {
  const stripe = getStripe();
  if (!isStripeConfigured() || !stripe) {
    return NextResponse.json(
      {
        error:
          "Payments aren't connected yet. Add your Stripe keys (see SETUP.md) to enable payouts onboarding.",
      },
      { status: 503 }
    );
  }
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sign in to set up payouts." },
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
  if (!(await deliveryTablesReady(service))) {
    return NextResponse.json(
      { error: DELIVERY_SETUP_MESSAGE },
      { status: 503 }
    );
  }

  const { data: profile } = await service
    .from("profiles")
    .select("username, stripe_account_id")
    .eq("id", user.id)
    .single();
  const profileRow = profile as {
    username?: string | null;
    stripe_account_id?: string | null;
  } | null;

  let accountId = profileRow?.stripe_account_id;

  if (!accountId) {
    let account;
    try {
      account = await stripe.v2.core.accounts.create({
        identity: { country: "US", entity_type: "individual" },
        contact_email: user.email ?? undefined,
        display_name:
          profileRow?.username ?? user.email ?? undefined,
        dashboard: "express",
        defaults: {
          currency: "usd",
          responsibilities: {
            fees_collector: "application",
            losses_collector: "application",
          },
        },
        configuration: {
          recipient: {
            capabilities: {
              stripe_balance: {
                stripe_transfers: { requested: true },
              },
            },
          },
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

    // Manual payouts (see header comment): the v2 API has no
    // schedule field, but the v1 update accepts it for v2 accounts.
    try {
      await stripe.accounts.update(accountId, {
        settings: { payouts: { schedule: { interval: "manual" } } },
      });
    } catch (err) {
      console.error(
        "[stripe onboarding] couldn't set manual payouts for",
        accountId,
        "— set it in the Stripe Dashboard (Connect → the account → Payout settings), or automatic payouts will send the recipient's money on Stripe's schedule:",
        err instanceof Error ? err.message : err
      );
    }

    await service
      .from("profiles")
      .update({ stripe_account_id: accountId })
      .eq("id", user.id);
  }

  const origin = new URL(request.url).origin;
  let link;
  try {
    link = await stripe.v2.core.accountLinks.create({
      account: accountId,
      use_case: {
        type: "account_onboarding",
        account_onboarding: {
          refresh_url: `${origin}/partner?onboarding=refresh`,
          return_url: `${origin}/api/delivery/stripe/onboarding/return`,
        },
      },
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
