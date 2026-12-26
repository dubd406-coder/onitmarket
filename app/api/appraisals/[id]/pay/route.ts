import { CRYPTO_EXCLUDED } from "@/lib/stablecoin";
import { NextResponse } from "next/server";
import { getStripe, isStripeConfigured } from "@/lib/stripe";
import { getAppraisalPriceCents } from "@/lib/appraisal";
import {
  getCurrentUser,
  getServiceSupabase,
  isSupabaseConfigured,
} from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

/**
 * POST /api/appraisals/[id]/pay — start a card payment for a
 * detailed appraisal.
 *
 * - Only the user who requested the appraisal can pay for it.
 * - Flat fee (default free; see APPRAISAL_PRICE_CENTS). When the
 *   price is 0 the appraisal is marked paid right away with no
 *   Stripe step at all. When a price is set, this is a platform
 *   payment — ONIT keeps the whole fee. It is NOT a marketplace
 *   sale: no platform fee, no seller payout, no Connect account
 *   needed.
 * - Creates a Stripe Checkout Session and records its id on the
 *   appraisal row. The appraisal is ONLY marked paid when the
 *   webhook sees checkout.session.completed (metadata type
 *   "appraisal") — never on an unpaid session.
 * - Success/cancel go back to /appraise with a status param and
 *   the appraisal id, so the page can show the result and offer
 *   to pay again after a cancellation.
 * - Returns the Checkout URL to redirect to, or { paid: true }
 *   when the appraisal is free.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase isn't connected yet." },
      { status: 503 }
    );
  }
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sign in to pay for a detailed appraisal." },
      { status: 401 }
    );
  }

  const { id: appraisalId } = await params;
  if (!appraisalId) {
    return NextResponse.json(
      { error: "Missing appraisal id." },
      { status: 400 }
    );
  }

  const service = getServiceSupabase();
  if (!service) {
    return NextResponse.json(
      { error: "Supabase isn't configured." },
      { status: 503 }
    );
  }

  const { data: appraisalRow, error: appraisalError } = await service
    .from("appraisals")
    .select("id, user_id, title, paid")
    .eq("id", appraisalId)
    .single();
  if (appraisalError || !appraisalRow) {
    const message = appraisalError?.message ?? "";
    const migrationMissing =
      (message.includes("paid") || message.includes("stripe_session_id")) &&
      (message.includes("does not exist") ||
        message.includes("column") ||
        message.includes("Could not find"));
    return NextResponse.json(
      {
        error: migrationMissing
          ? "Paid appraisals aren't set up yet — run supabase/migrations/009_appraisals_paid.sql in the Supabase SQL Editor (see SETUP.md §12)."
          : "Appraisal request not found.",
      },
      { status: migrationMissing ? 500 : 404 }
    );
  }
  const appraisal = appraisalRow as unknown as {
    id: string;
    user_id: string;
    title: string;
    paid: boolean;
  };

  if (appraisal.user_id !== user.id) {
    return NextResponse.json(
      { error: "Only the person who requested the appraisal can pay for it." },
      { status: 403 }
    );
  }
  if (appraisal.paid) {
    return NextResponse.json(
      { error: "This detailed appraisal is already paid." },
      { status: 400 }
    );
  }

  const amountCents = getAppraisalPriceCents();

  // Free appraisal — no Stripe step. Mark it paid right away.
  if (amountCents === 0) {
    const { error: markError } = await service
      .from("appraisals")
      .update({ paid: true })
      .eq("id", appraisal.id);
    if (markError) {
      return NextResponse.json(
        { error: markError.message ?? "Couldn't submit the appraisal." },
        { status: 500 }
      );
    }
    return NextResponse.json({ paid: true, appraisal_id: appraisal.id });
  }

  const stripe = getStripe();
  if (!isStripeConfigured() || !stripe) {
    return NextResponse.json(
      {
        error:
          "Payments aren't connected yet. Add your Stripe keys (see SETUP.md) to enable paid appraisals.",
      },
      { status: 503 }
    );
  }

  const origin = new URL(request.url).origin;
  let session;
  try {
    session = await stripe.checkout.sessions.create({
      mode: "payment",
      // Card-only until stablecoin is deliberately enabled (lib/stablecoin.ts).
      ...CRYPTO_EXCLUDED,
      line_items: [
        {
          price_data: {
            currency: "usd",
            product_data: {
              name: "Detailed appraisal",
              description: `A detailed appraisal of "${appraisal.title}".`,
            },
            unit_amount: amountCents,
          },
          quantity: 1,
        },
      ],
      // Platform payment — the whole fee stays with ONIT. No
      // destination charge, no application fee, no Connect account.
      metadata: {
        type: "appraisal",
        appraisal_id: appraisal.id,
        user_id: user.id,
      },
      success_url: `${origin}/appraise?appraisal=${appraisal.id}&payment=success`,
      cancel_url: `${origin}/appraise?appraisal=${appraisal.id}&payment=cancelled`,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Couldn't start checkout: ${err.message}`
            : "Couldn't start checkout.",
      },
      { status: 500 }
    );
  }

  // Record the session on the request so the webhook can match it.
  // If migration 009 hasn't run yet this update fails — say so
  // plainly instead of a cryptic database error.
  const { error: updateError } = await service
    .from("appraisals")
    .update({ stripe_session_id: session.id })
    .eq("id", appraisal.id);
  if (updateError) {
    const message = updateError.message ?? "";
    const migrationMissing =
      message.includes("stripe_session_id") &&
      (message.includes("does not exist") ||
        message.includes("column") ||
        message.includes("Could not find"));
    return NextResponse.json(
      {
        error: migrationMissing
          ? "Paid appraisals aren't set up yet — run supabase/migrations/009_appraisals_paid.sql in the Supabase SQL Editor (see SETUP.md §12)."
          : (updateError.message ?? "Couldn't save the checkout session."),
      },
      { status: 500 }
    );
  }

  return NextResponse.json({ url: session.url, appraisal_id: appraisal.id });
}
