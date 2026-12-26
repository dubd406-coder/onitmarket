import { NextResponse } from "next/server";
import { getStripe, isStripeConfigured, platformFeeCents } from "@/lib/stripe";
import {
  getCurrentUser,
  getServiceSupabase,
  isSupabaseConfigured,
} from "@/lib/supabase-server";
import type { Listing } from "@/lib/types";
import {
  CRYPTO_EXCLUDED,
  STABLECOIN_MAX_AMOUNT_CENTS,
  isStablecoinCheckoutEnabled,
} from "@/lib/stablecoin";

export const dynamic = "force-dynamic";

/**
 * POST /api/stripe/checkout — start a card payment for a listing.
 * Body: { listing_id, payment_method?: "card" | "stablecoin" }.
 * Stablecoin (USDC via Stripe, settles USD) is behind
 * STABLECOIN_CHECKOUT_ENABLED (default OFF, see lib/stablecoin.ts);
 * card checkout explicitly excludes crypto so a future Stripe
 * capability approval cannot auto-enable it.
 *
 * - Sale listings: buyer pays the list price.
 * - Auctions: only the winning bidder may pay, for the winning bid.
 * Creates a pending `orders` row first, then a Stripe Checkout
 * Session (destination charge: the platform fee stays with ONIT,
 * the rest goes to the seller's Connect account). Returns the
 * Checkout URL to redirect the buyer to.
 */
export async function POST(request: Request) {
  const stripe = getStripe();
  if (!isStripeConfigured() || !stripe) {
    return NextResponse.json(
      {
        error:
          "Payments aren't connected yet. Add your Stripe keys (see SETUP.md) to enable checkout.",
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
      { error: "Sign in to pay for a listing." },
      { status: 401 }
    );
  }

  let listingId: string;
  let paymentMethod: "card" | "stablecoin" = "card";
  try {
    const body = await request.json();
    listingId = String(body.listing_id ?? "");
    if (body.payment_method === "stablecoin") paymentMethod = "stablecoin";
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  if (!listingId) {
    return NextResponse.json(
      { error: "Missing listing_id." },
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

  if (listing.seller_id === user.id) {
    return NextResponse.json(
      { error: "You can't buy your own listing." },
      { status: 403 }
    );
  }

  // Work out what the buyer owes and whether this purchase is allowed.
  let amountCents: number;
  let lineName: string;
  if (listing.listing_type === "auction") {
    if (listing.auction_winner_id !== user.id) {
      return NextResponse.json(
        { error: "Only the auction winner can pay for this listing." },
        { status: 403 }
      );
    }
    if (listing.status !== "sold") {
      return NextResponse.json(
        { error: "This auction hasn't been finalized yet." },
        { status: 400 }
      );
    }
    // The amount owed is the winning bid's cash amount — money wins
    // pay the bid, combo wins pay the cash part. Item/work wins carry
    // no cash and are arranged with the seller instead.
    // Prefer the recorded winning bid; fall back to the winner's top
    // bid for auctions finalized before migration 011.
    let winningBid: { amount_cents: number } | null = null;
    if (listing.winning_bid_id) {
      const { data } = await service
        .from("bids")
        .select("amount_cents")
        .eq("id", listing.winning_bid_id)
        .single();
      winningBid = (data as { amount_cents: number } | null) ?? null;
    }
    if (!winningBid) {
      const { data } = await service
        .from("bids")
        .select("amount_cents")
        .eq("listing_id", listing.id)
        .eq("bidder_id", user.id)
        .order("amount_cents", { ascending: false })
        .limit(1);
      winningBid = (data?.[0] as { amount_cents: number } | undefined) ?? null;
    }
    if (!winningBid || winningBid.amount_cents <= 0) {
      return NextResponse.json(
        {
          error:
            "This win doesn't involve a card payment — message the seller to arrange the swap.",
        },
        { status: 400 }
      );
    }
    amountCents = winningBid.amount_cents;
    lineName = `Auction win: ${listing.title}`;
  } else if (listing.listing_type === "sale") {
    if (listing.status !== "active") {
      return NextResponse.json(
        { error: "This listing is no longer for sale." },
        { status: 400 }
      );
    }
    if (listing.price_cents === null) {
      return NextResponse.json(
        { error: "This listing has no price — make an offer instead." },
        { status: 400 }
      );
    }
    // Free listings never go through card checkout — a $0 Stripe
    // session would fail, and the buyer just messages the seller
    // to arrange pickup instead.
    if (listing.price_cents === 0) {
      return NextResponse.json(
        {
          error:
            "This item is free — message the seller to arrange pickup.",
        },
        { status: 400 }
      );
    }
    amountCents = listing.price_cents;
    lineName = listing.title;
  } else {
    return NextResponse.json(
      {
        error:
          "This is a trade/work listing — it can't be paid for by card. Propose a trade or work exchange instead.",
      },
      { status: 400 }
    );
  }

  // The seller must have finished Stripe Connect onboarding, or the
  // money has nowhere to go.
  const { data: sellerProfile } = await service
    .from("profiles")
    .select("stripe_account_id, stripe_onboarding_complete")
    .eq("id", listing.seller_id)
    .single();
  const sellerAccountId = (sellerProfile as { stripe_account_id?: string | null } | null)
    ?.stripe_account_id;
  const sellerReady = Boolean(
    (sellerProfile as { stripe_onboarding_complete?: boolean } | null)
      ?.stripe_onboarding_complete
  );
  if (!sellerAccountId || !sellerReady) {
    return NextResponse.json(
      {
        error:
          "The seller hasn't set up payments yet, so card checkout isn't available for this listing. Message them to arrange another way to pay.",
      },
      { status: 400 }
    );
  }

  // One live order per listing — don't let two buyers race to pay.
  const { data: existingOrders } = await service
    .from("orders")
    .select("id, status")
    .eq("listing_id", listing.id)
    .in("status", ["pending", "paid", "shipped", "delivered", "completed"]);
  if (existingOrders && existingOrders.length > 0) {
    return NextResponse.json(
      { error: "This listing already has an order in progress." },
      { status: 409 }
    );
  }

  if (paymentMethod === "stablecoin") {
    if (!isStablecoinCheckoutEnabled()) {
      return NextResponse.json(
        { error: "Stablecoin checkout isn't available yet. Pay by card instead." },
        { status: 503 }
      );
    }
    if ((listing.currency ?? "USD").toUpperCase() !== "USD") {
      return NextResponse.json(
        { error: "Stablecoin checkout is USD only. Pay by card instead." },
        { status: 400 }
      );
    }
    if (amountCents > STABLECOIN_MAX_AMOUNT_CENTS) {
      return NextResponse.json(
        { error: "Stablecoin checkout is limited to $10,000. Pay by card instead." },
        { status: 400 }
      );
    }
    // Each seller's connected account needs crypto_payments active.
    try {
      const sellerAccount = await stripe.accounts.retrieve(sellerAccountId);
      const cryptoStatus = (
        sellerAccount.capabilities as Record<string, string> | undefined
      )?.crypto_payments;
      if (cryptoStatus !== "active") {
        return NextResponse.json(
          { error: "This seller can't take stablecoin yet. Pay by card instead." },
          { status: 400 }
        );
      }
    } catch {
      return NextResponse.json(
        { error: "Couldn't verify stablecoin for this seller. Pay by card instead." },
        { status: 502 }
      );
    }
  }

  const feeCents = platformFeeCents(amountCents);
  const sellerCents = amountCents - feeCents;
  const currency = (listing.currency ?? "USD").toLowerCase();

  // Pending order first, so the webhook can match the payment to it.
  const { data: orderRows, error: orderError } = await service
    .from("orders")
    .insert({
      listing_id: listing.id,
      buyer_id: user.id,
      seller_id: listing.seller_id,
      amount_cents: amountCents,
      platform_fee_cents: feeCents,
      seller_amount_cents: sellerCents,
      currency: listing.currency ?? "USD",
      status: "pending",
    })
    .select("id")
    .limit(1);
  if (orderError || !orderRows || orderRows.length === 0) {
    return NextResponse.json(
      { error: orderError?.message ?? "Couldn't create the order." },
      { status: 500 }
    );
  }
  const orderId = (orderRows[0] as { id: string }).id;

  const origin = new URL(request.url).origin;
  let session;
  try {
    session = await stripe.checkout.sessions.create({
      mode: "payment",
      ...(paymentMethod === "stablecoin"
        ? { payment_method_types: ["crypto" as const] }
        : CRYPTO_EXCLUDED),
      // Collect the buyer's mailing address at checkout (Phase 2b):
      // it is the confirmed address the seller ships to, and
      // tracking + this address together are the shipment proof
      // that releases the seller's payout.
      shipping_address_collection: { allowed_countries: ["US"] },
      line_items: [
        {
          price_data: {
            currency,
            product_data: { name: lineName },
            unit_amount: amountCents,
          },
          quantity: 1,
        },
      ],
      payment_intent_data: {
        application_fee_amount: feeCents,
        transfer_data: { destination: sellerAccountId },
        metadata: { order_id: orderId, listing_id: listing.id },
      },
      metadata: {
        order_id: orderId,
        listing_id: listing.id,
        buyer_id: user.id,
        seller_id: listing.seller_id,
        payment_rail: paymentMethod,
      },
      success_url: `${origin}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/checkout/cancel?listing_id=${listing.id}`,
    });
  } catch (err) {
    // Don't leave a stuck pending order behind if Checkout failed.
    await service.from("orders").delete().eq("id", orderId);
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
    .from("orders")
    .update({ stripe_checkout_session_id: session.id })
    .eq("id", orderId);

  return NextResponse.json({ url: session.url, order_id: orderId });
}
