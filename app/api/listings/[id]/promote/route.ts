import { CRYPTO_EXCLUDED } from "@/lib/stablecoin";
import { NextResponse } from "next/server";
import { getStripe, isStripeConfigured } from "@/lib/stripe";
import {
  getPromotionDays,
  getPromotionPriceCents,
} from "@/lib/promotions";
import {
  getCurrentUser,
  getServiceSupabase,
  isSupabaseConfigured,
} from "@/lib/supabase-server";
import type { Listing } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * POST /api/listings/[id]/promote — start a card payment to promote
 * a listing (Phase 5C).
 *
 * - Only the listing's owner can promote it, and only while the
 *   listing is active.
 * - Flat fee (default $2 for 7 days; see PROMOTED_LISTING_PRICE_CENTS
 *   / PROMOTED_LISTING_DAYS). This is a platform payment — ONIT keeps
 *   the whole fee. It is NOT a marketplace sale: no platform fee,
 *   no seller payout, no Connect account needed.
 * - Creates a pending `promotions` row first, then a Stripe Checkout
 *   Session. The promotion ONLY becomes active when the webhook sees
 *   checkout.session.completed — never on an unpaid session.
 *   A second purchase extends the current promotion (see the webhook).
 * - Returns the Checkout URL to redirect the seller to.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const stripe = getStripe();
  if (!isStripeConfigured() || !stripe) {
    return NextResponse.json(
      {
        error:
          "Payments aren't connected yet. Add your Stripe keys (see SETUP.md) to enable promotions.",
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
      { error: "Sign in to promote a listing." },
      { status: 401 }
    );
  }

  const { id: listingId } = await params;
  if (!listingId) {
    return NextResponse.json(
      { error: "Missing listing id." },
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

  const { data: listingRow, error: listingError } = await service
    .from("listings")
    .select("*")
    .eq("id", listingId)
    .single();
  if (listingError || !listingRow) {
    return NextResponse.json(
      { error: "Listing not found." },
      { status: 404 }
    );
  }
  const listing = listingRow as unknown as Listing;

  if (listing.seller_id !== user.id) {
    return NextResponse.json(
      { error: "Only the listing's owner can promote it." },
      { status: 403 }
    );
  }
  if (listing.status !== "active") {
    return NextResponse.json(
      { error: "Only active listings can be promoted." },
      { status: 400 }
    );
  }

  const amountCents = getPromotionPriceCents();
  const durationDays = getPromotionDays();

  // Pending promotion first, so the webhook can match the payment
  // to it. If migration 006 hasn't run yet this insert fails —
  // say so plainly instead of a cryptic database error.
  const { data: promotionRows, error: promotionError } = await service
    .from("promotions")
    .insert({
      listing_id: listing.id,
      seller_id: user.id,
      amount_cents: amountCents,
      duration_days: durationDays,
      status: "pending",
    })
    .select("id")
    .limit(1);
  if (promotionError || !promotionRows || promotionRows.length === 0) {
    const message = promotionError?.message ?? "";
    const migrationMissing =
      message.includes("promotions") &&
      (message.includes("does not exist") ||
        message.includes("relation") ||
        message.includes("Could not find"));
    return NextResponse.json(
      {
        error: migrationMissing
          ? "Promotions aren't set up yet — run supabase/migrations/006_promotions.sql in the Supabase SQL Editor (see SETUP.md §11)."
          : (promotionError?.message ?? "Couldn't create the promotion."),
      },
      { status: 500 }
    );
  }
  const promotionId = (promotionRows[0] as { id: string }).id;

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
              name: `Promote listing: ${listing.title}`,
              description: `Boosted to the top of browse, search, and the homepage for ${durationDays} days.`,
            },
            unit_amount: amountCents,
          },
          quantity: 1,
        },
      ],
      // Platform payment — the whole fee stays with ONIT. No
      // destination charge, no application fee, no Connect account.
      metadata: {
        type: "promotion",
        promotion_id: promotionId,
        listing_id: listing.id,
        seller_id: user.id,
      },
      success_url: `${origin}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/listings/${listing.id}?promote=cancelled`,
    });
  } catch (err) {
    // Don't leave a stuck pending promotion behind if Checkout failed.
    await service.from("promotions").delete().eq("id", promotionId);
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

  await service
    .from("promotions")
    .update({ stripe_checkout_session_id: session.id })
    .eq("id", promotionId);

  return NextResponse.json({ url: session.url, promotion_id: promotionId });
}
