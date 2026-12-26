import { NextResponse } from "next/server";
import { getStripe, isStripeConfigured } from "@/lib/stripe";
import {
  getCurrentUser,
  getServiceSupabase,
} from "@/lib/supabase-server";
import { deliveryTablesReady, DELIVERY_SETUP_MESSAGE } from "@/lib/delivery-server";

export const dynamic = "force-dynamic";

/**
 * POST /api/delivery/payouts/[id]/release — transfer an owed payout to the
 * recipient's Stripe Connect account.
 *
 * The platform is the merchant of record (it collected the payment
 * at checkout), so it pays the recipient's share with a Connect
 * transfer: partner = the leg's menu-price subtotal, courier = the
 * leg's delivery fee. The recipient must have finished Connect
 * onboarding first; otherwise the release fails with a clear error
 * and the payout stays "owed".
 *
 * Idempotent: a payout already marked "paid" is never sent twice
 * (the status check + update happen before the transfer is marked
 * paid, and a retry after a failed transfer is safe because the
 * payout is only marked paid once the transfer succeeds).
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const stripe = getStripe();
  if (!isStripeConfigured() || !stripe) {
    return NextResponse.json(
      {
        error:
          "Payments aren't connected yet. Add your Stripe keys (see SETUP.md) to release payouts.",
      },
      { status: 503 }
    );
  }
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 });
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

  const { data: payout } = await service
    .from("delivery_payouts")
    .select("id, recipient_id, role, order_id, leg_id, amount_cents, currency, status")
    .eq("id", id)
    .single();
  if (!payout) {
    return NextResponse.json({ error: "Payout not found." }, { status: 404 });
  }
  const payoutRow = payout as unknown as {
    id: string;
    recipient_id: string;
    role: string;
    order_id: string | null;
    leg_id: string | null;
    amount_cents: number;
    currency: string;
    status: string;
  };
  if (payoutRow.recipient_id !== user.id) {
    return NextResponse.json(
      { error: "This payout isn't yours." },
      { status: 403 }
    );
  }
  if (payoutRow.status === "paid") {
    return NextResponse.json({ ok: true, status: "paid" });
  }
  if (payoutRow.amount_cents <= 0) {
    return NextResponse.json(
      { error: "Nothing to pay out." },
      { status: 400 }
    );
  }

  const { data: profile } = await service
    .from("profiles")
    .select("stripe_account_id, stripe_onboarding_complete")
    .eq("id", payoutRow.recipient_id)
    .single();
  const accountId = (
    profile as { stripe_account_id?: string | null; stripe_onboarding_complete?: boolean } | null
  )?.stripe_account_id;
  const ready = Boolean(
    (profile as { stripe_onboarding_complete?: boolean } | null)
      ?.stripe_onboarding_complete
  );
  if (!accountId || !ready) {
    return NextResponse.json(
      {
        error:
          "Finish Stripe Connect onboarding first — payouts have nowhere to go until your bank account is linked.",
      },
      { status: 400 }
    );
  }

  let transfer;
  try {
    // Idempotency key per payout: concurrent/retried calls return the
    // SAME transfer instead of paying twice.
    transfer = await stripe.transfers.create(
      {
        amount: payoutRow.amount_cents,
        currency: (payoutRow.currency ?? "USD").toLowerCase(),
        destination: accountId,
        metadata: {
          payout_id: payoutRow.id,
          order_id: payoutRow.order_id ?? "",
          leg_id: payoutRow.leg_id ?? "",
          role: payoutRow.role,
        },
      },
      { idempotencyKey: `delivery-payout-${payoutRow.id}` }
    );
  } catch (err) {
    await service
      .from("delivery_payouts")
      .update({ status: "failed" })
      .eq("id", payoutRow.id)
      .eq("status", "owed");
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Couldn't send the payout: ${err.message}`
            : "Couldn't send the payout.",
      },
      { status: 500 }
    );
  }

  await service
    .from("delivery_payouts")
    .update({
      status: "paid",
      stripe_payout_id: transfer.id,
      paid_at: new Date().toISOString(),
    })
    .eq("id", payoutRow.id)
    .in("status", ["owed", "failed"]);

  return NextResponse.json({ ok: true, status: "paid", transfer_id: transfer.id });
}
