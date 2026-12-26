import type { DeliveryCartLine } from "./delivery-types";

/**
 * Delivery order pricing — the whole delivery business model in
 * one place. Server and client safe: env vars are read lazily
 * inside functions only, never at module scope (reading
 * process.env at module scope throws in the browser).
 *
 *   subtotal      = sum of menu prices (what the partner is owed)
 *   service fee   = MARKUP_PERCENT of subtotal (env only — the
 *                   rate is never sent to the browser; totals are
 *                   priced server-side and only dollar amounts
 *                   come back)
 *   delivery fees = the customer's offered fee per delivery leg —
 *                   one leg per place in the order
 *   total         = subtotal + service fee + delivery fees
 *
 * DEMO MODE: when MARKUP_PERCENT is unset or invalid, delivery
 * runs in demo mode only — browse example places, view a place,
 * add to cart, see per-leg totals (service fee $0). Checkout,
 * courier/partner dashboards and payouts stay unavailable until
 * MARKUP_PERCENT is set and the delivery tables exist. A missing
 * MARKUP_PERCENT never throws, never fails the Market build, and
 * never affects any non-delivery page.
 */

/** The minimum delivery fee per leg, in cents ($10.00). A customer
    offers the delivery fee for each leg at checkout and can raise
    it for faster service, but never below this. A courier can bid
    below the offered fee to win a leg, but never below this either.
    A dollar amount, not a share — it is shown to customers and
    couriers as a price, which is fine. */
export const DELIVERY_FEE_CENTS = 1000;

/** The most a customer can offer for one leg, in cents ($100).
 * A sanity cap against typos — nobody needs a higher delivery fee. */
export const MAX_OFFERED_FEE_CENTS = 10000;

/**
 * The markup on the items subtotal, in percent of the menu prices.
 * Set MARKUP_PERCENT in .env.local (or Vercel env vars).
 * Returns null when unset or invalid — delivery then runs in demo
 * mode only. Never throws: the rest of Market must be unaffected.
 * Server only — call it from API routes / server code, never from
 * a client component (the value must never reach the browser).
 */
export function getMarkupPercentOrNull(): number | null {
  const value = process.env.MARKUP_PERCENT?.trim();
  const raw = value ? Number(value) : NaN;
  if (Number.isFinite(raw) && raw >= 0 && raw <= 100) return raw;
  return null;
}

/** True when delivery pricing is configured (live checkout allowed). */
export function isDeliveryPricingConfigured(): boolean {
  return getMarkupPercentOrNull() !== null;
}

/** Service fee for an items subtotal, in integer cents (rounded).
 * 0 in demo mode (pricing unconfigured). */
export function markupCents(subtotalCents: number): number {
  const pct = getMarkupPercentOrNull();
  if (pct === null) return 0;
  return Math.round((subtotalCents * pct) / 100);
}

/**
 * The platform's share of the courier's TOTAL on a delivery, in
 * percent — the agreed delivery fee PLUS any tip the customer left.
 * Set DELIVERY_FEE_PLATFORM_PERCENT in env (server only); when
 * unset, the default applies. The share applies to the total
 * whether or not there is a tip: with no tip it is simply the
 * share of the agreed fee. Never rendered anywhere — customers
 * and couriers see dollar amounts only.
 *
 * Read lazily, and only on the server — this module is also
 * imported by client components, and process.env is not available
 * in the browser.
 */
const DEFAULT_DELIVERY_FEE_PLATFORM_PERCENT = 10;

export function getDeliveryFeePlatformPercent(): number {
  const value = process.env.DELIVERY_FEE_PLATFORM_PERCENT?.trim();
  const raw = value ? Number(value) : NaN;
  if (Number.isFinite(raw) && raw >= 0 && raw <= 100) return raw;
  return DEFAULT_DELIVERY_FEE_PLATFORM_PERCENT;
}

/**
 * The platform's share of a courier's total on a delivery, in
 * cents — the agreed delivery fee plus any tip. The courier keeps
 * the rest (see courierDeliveryEarningsCents) — the two always add
 * up to the total exactly.
 */
export function platformDeliveryFeeCents(
  agreedCents: number,
  tipCents: number = 0
): number {
  const total = agreedCents + tipCents;
  return Math.round((total * getDeliveryFeePlatformPercent()) / 100);
}

/**
 * What the courier earns from a delivery, in cents — their share
 * of the agreed fee plus any tip (the total minus the platform's
 * share — the two always add up to the total exactly).
 */
export function courierDeliveryEarningsCents(
  agreedCents: number,
  tipCents: number = 0
): number {
  return agreedCents + tipCents - platformDeliveryFeeCents(agreedCents, tipCents);
}

/** Format integer cents as $X.XX. */
export function formatPrice(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

/**
 * A customer-offered delivery fee, forced into the allowed range:
 * never below the flat-rate floor, never above the cap. The floor
 * is the guarantee — a fee can never price below it, even if the
 * client sends a smaller number (checkout re-validates this too).
 */
export function clampOfferedFee(cents: number): number {
  if (!Number.isFinite(cents)) return DELIVERY_FEE_CENTS;
  return Math.max(
    DELIVERY_FEE_CENTS,
    Math.min(MAX_OFFERED_FEE_CENTS, Math.round(cents))
  );
}

export interface DeliveryLegTotals {
  partner_id: string;
  partner_name: string;
  /** Menu-price subtotal for this place (the partner's payout). */
  subtotal_cents: number;
  /** The customer's offered delivery fee for this leg. */
  fee_cents: number;
  lines: DeliveryCartLine[];
}

export interface DeliveryOrderTotals {
  subtotal_cents: number;
  markup_cents: number;
  delivery_fees_cents: number;
  total_cents: number;
  legs: DeliveryLegTotals[];
  /** True when MARKUP_PERCENT isn't configured — demo totals
      (service fee $0, checkout disabled). */
  demo: boolean;
}

/**
 * Group cart lines by place and price the whole order.
 * offeredFees maps partner_id -> the customer's offered delivery fee
 * for that leg, in cents (from the cart page). Missing entries fall
 * back to the flat-rate floor; every fee is clamped into range.
 */
export function priceOrder(
  lines: DeliveryCartLine[],
  offeredFees?: Record<string, number>
): DeliveryOrderTotals {
  const byPartner = new Map<string, DeliveryLegTotals>();
  for (const line of lines) {
    const existing = byPartner.get(line.partner_id);
    const lineTotal = line.price_cents * line.quantity;
    if (existing) {
      existing.subtotal_cents += lineTotal;
      existing.lines.push(line);
    } else {
      byPartner.set(line.partner_id, {
        partner_id: line.partner_id,
        partner_name: line.partner_name,
        subtotal_cents: lineTotal,
        fee_cents: clampOfferedFee(offeredFees?.[line.partner_id] ?? DELIVERY_FEE_CENTS),
        lines: [line],
      });
    }
  }
  const legs = [...byPartner.values()];
  const subtotal_cents = legs.reduce((sum, leg) => sum + leg.subtotal_cents, 0);
  const markup = markupCents(subtotal_cents);
  const delivery_fees_cents = legs.reduce((sum, leg) => sum + leg.fee_cents, 0);
  return {
    subtotal_cents,
    markup_cents: markup,
    delivery_fees_cents,
    total_cents: subtotal_cents + markup + delivery_fees_cents,
    legs,
    demo: !isDeliveryPricingConfigured(),
  };
}
