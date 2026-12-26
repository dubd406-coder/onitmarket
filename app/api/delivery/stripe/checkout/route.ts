import { CRYPTO_EXCLUDED } from "@/lib/stablecoin";
import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripe, isStripeConfigured } from "@/lib/stripe";
import {
  DELIVERY_FEE_CENTS,
  formatPrice,
  isDeliveryPricingConfigured,
  markupCents,
} from "@/lib/delivery-pricing";
import { clampOfferedFee } from "@/lib/delivery-pricing";
import {
  getCurrentUser,
  getServiceSupabase,
} from "@/lib/supabase-server";
import { deliveryTablesReady, DELIVERY_SETUP_MESSAGE } from "@/lib/delivery-server";
import type { DeliveryMenuItem } from "@/lib/delivery-types";

export const dynamic = "force-dynamic";

/**
 * POST /api/delivery/stripe/checkout — start a card payment for a cart.
 * Body: { items: [{ menu_item_id, quantity }],
 *         delivery_fees?: { partner_id: cents }, delivery_address }.
 *
 * The cart is re-priced on the server from the live menu (never
 * trusted from the client):
 *   subtotal = menu prices
 *   service fee = the configured rate on the subtotal (see
 *                 lib/delivery-pricing.ts — env only, never shown)
 *   delivery = the customer's offered fee per place in the order
 *              (one leg), clamped into range server-side — never
 *              below the flat-rate floor. The customer is charged
 *              the offered fee; if a courier later wins the leg for
 *              less, the difference is refunded (see lib/delivery-bidding.ts).
 * The order + order_items + delivery_legs rows are created first
 * (status "pending"), then a Stripe Checkout Session with transparent
 * line items: each menu item at menu price, one markup line, and
 * one delivery-fee line per leg — so the buyer sees the split.
 * The webhook marks the order "placed" and activates the legs on
 * checkout.session.completed.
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
  if (!isDeliveryPricingConfigured()) {
    return NextResponse.json(
      { error: DELIVERY_SETUP_MESSAGE },
      { status: 503 }
    );
  }
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sign in to check out." },
      { status: 401 }
    );
  }

  let body: {
    items?: { menu_item_id: string; quantity: number }[];
    delivery_fees?: Record<string, unknown>;
    delivery_address?: Record<string, unknown>;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const items = body.items ?? [];
  if (items.length === 0) {
    return NextResponse.json({ error: "Your cart is empty." }, { status: 400 });
  }
  const address = body.delivery_address ?? {};
  if (!address.line1 || !address.postal_code) {
    return NextResponse.json(
      { error: "Add a delivery address first." },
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
  if (!(await deliveryTablesReady(service))) {
    return NextResponse.json(
      { error: DELIVERY_SETUP_MESSAGE },
      { status: 503 }
    );
  }

  // Load the menu items from the DB and re-price everything here.
  const ids = [...new Set(items.map((i) => i.menu_item_id))];
  const { data: menuRows, error: menuError } = await service
    .from("delivery_menu_items")
    .select("*, partner:delivery_partners(*)")
    .in("id", ids);
  if (menuError || !menuRows) {
    return NextResponse.json(
      { error: "Couldn't load the menu." },
      { status: 500 }
    );
  }
  const byId = new Map<string, DeliveryMenuItem & { partner: { id: string; name: string; is_active: boolean } }>();
  for (const row of menuRows as unknown as (DeliveryMenuItem & { partner: { id: string; name: string; is_active: boolean } })[]) {
    byId.set(row.id, row);
  }

  // Group by place (one delivery leg per place).
  const legs = new Map<
    string,
    { partnerName: string; subtotal: number; lines: { item: DeliveryMenuItem; quantity: number }[] }
  >();
  for (const req of items) {
    const item = byId.get(req.menu_item_id);
    const qty = Math.floor(Number(req.quantity));
    if (!item || !Number.isFinite(qty) || qty <= 0) {
      return NextResponse.json(
        { error: "One of the items in your cart is no longer available." },
        { status: 400 }
      );
    }
    if (!item.is_available || !item.partner?.is_active) {
      return NextResponse.json(
        { error: `"${item.name}" is no longer available.` },
        { status: 400 }
      );
    }
    const leg = legs.get(item.partner_id) ?? {
      partnerName: item.partner.name,
      subtotal: 0,
      lines: [],
    };
    leg.subtotal += item.price_cents * qty;
    leg.lines.push({ item, quantity: qty });
    legs.set(item.partner_id, leg);
  }

  const legList = [...legs.entries()];
  const subtotalCents = legList.reduce((sum, [, leg]) => sum + leg.subtotal, 0);
  const markup = markupCents(subtotalCents);
  // The customer's offered fee per leg, clamped into range
  // server-side — never below the flat-rate floor. An offer the
  // client sends below the floor is raised to the floor, not trusted.
  const offeredFees = new Map<string, number>();
  for (const [partnerId] of legList) {
    const raw = body.delivery_fees?.[partnerId];
    offeredFees.set(
      partnerId,
      clampOfferedFee(
        typeof raw === "number" && Number.isFinite(raw)
          ? raw
          : DELIVERY_FEE_CENTS
      )
    );
  }
  const deliveryFeesCents = legList.reduce(
    (sum, [partnerId]) => sum + (offeredFees.get(partnerId) ?? DELIVERY_FEE_CENTS),
    0
  );
  const totalCents = subtotalCents + markup + deliveryFeesCents;

  // Pending order first, so the webhook can match the payment to it.
  const { data: orderRows, error: orderError } = await service
    .from("delivery_orders")
    .insert({
      customer_id: user.id,
      status: "pending",
      subtotal_cents: subtotalCents,
      markup_cents: markup,
      delivery_fees_cents: deliveryFeesCents,
      total_cents: totalCents,
      currency: "USD",
      delivery_address: {
        name: address.name ?? null,
        line1: address.line1 ?? null,
        line2: address.line2 ?? null,
        city: address.city ?? null,
        state: address.state ?? null,
        postal_code: address.postal_code ?? null,
      },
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

  // Order items (name/price snapshotted) + one delivery leg per place.
  const orderItems = legList.flatMap(([partnerId, leg]) =>
    leg.lines.map((line) => ({
      order_id: orderId,
      partner_id: partnerId,
      menu_item_id: line.item.id,
      name: line.item.name,
      price_cents: line.item.price_cents,
      quantity: line.quantity,
    }))
  );
  const { error: itemsError } = await service
    .from("delivery_order_items")
    .insert(orderItems);
  if (itemsError) {
    await service.from("delivery_orders").delete().eq("id", orderId);
    return NextResponse.json(
      { error: "Couldn't create the order." },
      { status: 500 }
    );
  }
  const { error: legsError } = await service.from("delivery_legs").insert(
    legList.map(([partnerId]) => ({
      order_id: orderId,
      partner_id: partnerId,
      status: "pending",
      fee_cents: offeredFees.get(partnerId) ?? DELIVERY_FEE_CENTS,
      offered_fee_cents: offeredFees.get(partnerId) ?? DELIVERY_FEE_CENTS,
    }))
  );
  if (legsError) {
    await service.from("delivery_orders").delete().eq("id", orderId);
    return NextResponse.json(
      { error: "Couldn't create the order." },
      { status: 500 }
    );
  }

  // Transparent line items: menu items at menu price, the service
  // fee as its own line, and one delivery-fee line per leg.
  const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [];
  for (const [, leg] of legList) {
    for (const line of leg.lines) {
      lineItems.push({
        price_data: {
          currency: "usd",
          product_data: { name: `${line.item.name} — ${leg.partnerName}` },
          unit_amount: line.item.price_cents,
        },
        quantity: line.quantity,
      });
    }
  }
  if (markup > 0) {
    lineItems.push({
      price_data: {
        currency: "usd",
        product_data: {
          name: "Service fee",
        },
        unit_amount: markup,
      },
      quantity: 1,
    });
  }
  for (const [partnerId, leg] of legList) {
    lineItems.push({
      price_data: {
        currency: "usd",
        product_data: {
          name: `Delivery fee — ${leg.partnerName}`,
        },
        unit_amount: offeredFees.get(partnerId) ?? DELIVERY_FEE_CENTS,
      },
      quantity: 1,
    });
  }

  const origin = new URL(request.url).origin;
  let session;
  try {
    session = await stripe.checkout.sessions.create({
      mode: "payment",
      // Card-only until stablecoin is deliberately enabled (lib/stablecoin.ts).
      ...CRYPTO_EXCLUDED,
      shipping_address_collection: { allowed_countries: ["US"] },
      line_items: lineItems,
      metadata: {
        order_id: orderId,
        customer_id: user.id,
      },
      success_url: `${origin}/delivery/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/delivery/checkout/cancel`,
    });
  } catch (err) {
    // Don't leave a stuck pending order behind if Checkout failed.
    await service.from("delivery_orders").delete().eq("id", orderId);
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
    .from("delivery_orders")
    .update({ stripe_checkout_session_id: session.id })
    .eq("id", orderId);

  return NextResponse.json({
    url: session.url,
    order_id: orderId,
    total_cents: totalCents,
    total: formatPrice(totalCents),
  });
}
