import { CRYPTO_EXCLUDED } from "@/lib/stablecoin";
import { NextResponse } from "next/server";
import { getStripe, isStripeConfigured } from "@/lib/stripe";
import { getReserveFeeCents } from "@/lib/reserve";
import { isJobAuction } from "@/lib/auction";
import {
  getCurrentUser,
  getServiceSupabase,
  isSupabaseConfigured,
} from "@/lib/supabase-server";
import type { Listing } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * POST /api/listings/[id]/reserve — set, change, or remove the
 * reserve price on the seller's own auction (Derrick, Dec 11, 2026).
 * Body: { reserve_cents } — a positive amount to set/change, or
 * 0 / null to remove.
 *
 * - Setting or changing a reserve costs a flat $1 fee, paid by
 *   card through Stripe Checkout (same pattern as promoted
 *   listings). The new amount is stored as pending and ONLY
 *   becomes the active reserve when the webhook sees the payment
 *   complete — an unpaid session changes nothing, and any reserve
 *   already in force stays in force until then.
 * - Removing a reserve is free and immediate.
 * - The amount lives in the owner-only auction_reserves table;
 *   buyers never see it, only "Reserve met" / "Reserve not met".
 * - Job auctions can't take a reserve (the poster's budget
 *   already caps worker quotes).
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
      { error: "Sign in to set a reserve price." },
      { status: 401 }
    );
  }

  const { id: listingId } = await params;
  let reserveCents: number | null;
  try {
    const body = await request.json();
    reserveCents =
      body.reserve_cents === null || body.reserve_cents === undefined
        ? null
        : Math.round(Number(body.reserve_cents));
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  if (
    reserveCents !== null &&
    (!Number.isFinite(reserveCents) || reserveCents < 0)
  ) {
    return NextResponse.json(
      { error: "Enter a reserve price above $0, or 0 to remove it." },
      { status: 400 }
    );
  }
  if (reserveCents !== null && reserveCents > 100_000_000) {
    return NextResponse.json(
      { error: "That reserve price is too high." },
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
    return NextResponse.json({ error: "Listing not found." }, { status: 404 });
  }
  const listing = listingRow as unknown as Listing;

  if (listing.seller_id !== user.id) {
    return NextResponse.json(
      { error: "Only the listing's owner can set a reserve price." },
      { status: 403 }
    );
  }
  if (listing.listing_type !== "auction") {
    return NextResponse.json(
      { error: "Reserve prices are for auctions." },
      { status: 400 }
    );
  }
  if (isJobAuction(listing)) {
    return NextResponse.json(
      {
        error:
          "Job auctions don't take a reserve — your budget already caps the quotes.",
      },
      { status: 400 }
    );
  }
  if (listing.status !== "active" || listing.auction_winner_id) {
    return NextResponse.json(
      { error: "This auction is already finished." },
      { status: 400 }
    );
  }
  if (
    listing.auction_ends_at &&
    new Date(listing.auction_ends_at) <= new Date()
  ) {
    return NextResponse.json(
      { error: "This auction has already ended." },
      { status: 400 }
    );
  }

  const migrationHint =
    "Reserve prices aren't set up yet — run supabase/migrations/017_auction_reserve.sql in the Supabase SQL Editor.";
  const isMissingTable = (message: string) =>
    message.includes("auction_reserves") &&
    (message.includes("does not exist") ||
      message.includes("relation") ||
      message.includes("Could not find"));

  // Remove: free and immediate.
  if (!reserveCents) {
    const { error } = await service
      .from("auction_reserves")
      .delete()
      .eq("listing_id", listing.id);
    if (error) {
      return NextResponse.json(
        {
          error: isMissingTable(error.message)
            ? migrationHint
            : error.message,
        },
        { status: 503 }
      );
    }
    return NextResponse.json({ ok: true, removed: true });
  }

  const stripe = getStripe();
  if (!isStripeConfigured() || !stripe) {
    return NextResponse.json(
      {
        error:
          "Payments aren't connected yet. Add your Stripe keys (see SETUP.md) to enable reserve prices.",
      },
      { status: 503 }
    );
  }

  // Store the asked-for amount as pending first, so the webhook can
  // match the payment to it. Any reserve already in force stays in
  // force until the payment clears.
  const { error: upsertError } = await service
    .from("auction_reserves")
    .upsert(
      {
        listing_id: listing.id,
        seller_id: user.id,
        pending_reserve_cents: reserveCents,
        stripe_checkout_session_id: null,
      },
      { onConflict: "listing_id" }
    );
  if (upsertError) {
    return NextResponse.json(
      {
        error: isMissingTable(upsertError.message)
          ? migrationHint
          : upsertError.message,
      },
      { status: 503 }
    );
  }

  const feeCents = getReserveFeeCents();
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
              name: `Reserve price: ${listing.title}`,
              description:
                "Your reserve price takes effect as soon as this payment clears. Buyers see only whether the reserve is met, never the amount.",
            },
            unit_amount: feeCents,
          },
          quantity: 1,
        },
      ],
      // Platform payment — the whole fee stays with ONIT. No
      // destination charge, no application fee, no Connect account.
      metadata: {
        type: "reserve",
        listing_id: listing.id,
        seller_id: user.id,
      },
      success_url: `${origin}/listings/${listing.id}?reserve=paid`,
      cancel_url: `${origin}/listings/${listing.id}?reserve=cancelled`,
    });
  } catch (err) {
    // Don't leave a stuck pending reserve behind if Checkout failed.
    await service
      .from("auction_reserves")
      .update({ pending_reserve_cents: null })
      .eq("listing_id", listing.id);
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
    .from("auction_reserves")
    .update({ stripe_checkout_session_id: session.id })
    .eq("listing_id", listing.id);

  return NextResponse.json({ url: session.url });
}
