import Stripe from "stripe";

/**
 * Server-only Stripe helpers (Phase 2).
 * No Stripe code runs when keys are missing — every route checks
 * isStripeConfigured() first and returns a clear "not connected"
 * error instead of crashing. No keys are ever hardcoded.
 *
 * Environment variables (see .env.local.example):
 *   STRIPE_SECRET_KEY        Secret key (server only).
 *   STRIPE_PUBLISHABLE_KEY   Publishable key (only needed if client-side
 *                            Stripe.js is added later; Checkout here is
 *                            hosted, so the secret key is enough).
 *   STRIPE_WEBHOOK_SECRET    Signing secret for /api/stripe/webhook.
 *   PLATFORM_FEE_PERCENT     Platform fee, percent of the order total.
 *                            ONE configurable value — change it here via
 *                            env to change the fee everywhere.
 */

/**
 * THE platform fee, in percent of the order total.
 * Set PLATFORM_FEE_PERCENT in .env.local (or Vercel env vars).
 * There is no default in the code — the value must be configured.
 *
 * Read lazily, and only on the server: if this module is ever imported
 * by a client component, reading process.env at module scope would
 * throw on every page load in the browser (that exact bug broke
 * OnIt Express in Dec 2026 — see its lib/stripe.ts). The fee value
 * stays server-only; the client never sees it.
 */
export function getPlatformFeePercent(): number {
  // Empty string must not become 0 (Number("") === 0) — a blank env
  // var in Vercel would silently zero the platform fee.
  const value = process.env.PLATFORM_FEE_PERCENT?.trim();
  const raw = value ? Number(value) : NaN;
  if (Number.isFinite(raw) && raw >= 0 && raw <= 100) return raw;
  throw new Error(
    "PLATFORM_FEE_PERCENT is not set. Set it in .env.local or in the Vercel env vars.",
  );
}

export function isStripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

let stripeClient: Stripe | null = null;

/** Stripe client. Returns null when STRIPE_SECRET_KEY is not set. */
export function getStripe(): Stripe | null {
  if (!process.env.STRIPE_SECRET_KEY) return null;
  if (!stripeClient) {
    stripeClient = new Stripe(process.env.STRIPE_SECRET_KEY);
  }
  return stripeClient;
}

/** Platform fee for an order total, in integer cents (rounded). */
export function platformFeeCents(amountCents: number): number {
  return Math.round((amountCents * getPlatformFeePercent()) / 100);
}

export interface CheckoutShippingAddress {
  name?: string | null;
  address?: {
    line1?: string | null;
    line2?: string | null;
    city?: string | null;
    state?: string | null;
    postal_code?: string | null;
    country?: string | null;
  } | null;
}

/**
 * The buyer's mailing address from a Stripe Checkout Session.
 *
 * Stripe's API moved the shipping details under
 * `collected_information.shipping_details` — the top-level
 * `shipping_details` field is no longer populated in the API
 * version this SDK uses, so reading only it silently saves null
 * and the order ends up with no mailing address even though the
 * buyer typed one at checkout (verified Dec 8 2026 against a live
 * test session: top-level `shipping_details` absent,
 * `collected_information.shipping_details` present). Read the
 * current location first, fall back to the legacy field, then to
 * the customer details (which carry the same address). Returns the
 * address in the shape the order record stores, or null when
 * Stripe collected no address.
 */
export function extractCheckoutShippingAddress(
  session: unknown
): CheckoutShippingAddress | null {
  const s = session as {
    collected_information?: {
      shipping_details?: CheckoutShippingAddress | null;
    } | null;
    shipping_details?: CheckoutShippingAddress | null;
    customer_details?: {
      name?: string | null;
      address?: CheckoutShippingAddress["address"];
    } | null;
  } | null;
  if (!s) return null;
  const details =
    s.collected_information?.shipping_details ?? s.shipping_details ?? null;
  if (details?.address) {
    return { name: details.name ?? null, address: details.address };
  }
  const customer = s.customer_details;
  if (customer?.address) {
    return { name: customer.name ?? null, address: customer.address };
  }
  return null;
}
