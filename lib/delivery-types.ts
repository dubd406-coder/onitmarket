/**
 * Delivery (OnIt Express, merged into ONIT Market) shared types.
 * Money is always integer cents. These are the DELIVERY tables'
 * types — they are separate from the Marketplace's listings/orders
 * types in lib/types.ts (Market orders have listing_id/buyer_id/
 * seller_id; delivery orders have subtotal/markup/delivery fees).
 */

export type DeliveryUserRole = "customer" | "partner" | "courier" | "admin";

export interface DeliveryProfile {
  id: string;
  username: string;
  role: DeliveryUserRole;
  phone: string | null;
  /** Stripe Connect account id; null until onboarding starts. */
  stripe_account_id?: string | null;
  /** True once Stripe reports the Connect account can receive transfers. */
  stripe_onboarding_complete?: boolean;
  created_at: string;
  updated_at: string;
}

export type DeliveryPartnerCategory =
  | "restaurants"
  | "groceries"
  | "household"
  | "hardware"
  | "auto-parts";

export const PARTNER_CATEGORIES: {
  slug: DeliveryPartnerCategory;
  name: string;
  emoji: string;
  image: string;
  description: string;
}[] = [
  { slug: "restaurants", name: "Restaurants", emoji: "🍽️", image: "/images/cat-restaurants.jpg", description: "Local restaurants that don't deliver — we bring the food to you." },
  { slug: "groceries", name: "Groceries", emoji: "🛒", image: "/images/cat-groceries.jpg", description: "Groceries and everyday food from local stores." },
  { slug: "household", name: "Household", emoji: "🏠", image: "/images/cat-household.jpg", description: "Household goods and everyday essentials." },
  { slug: "hardware", name: "Hardware & Tools", emoji: "🔧", image: "/images/cat-hardware.jpg", description: "Tools, hardware, and building supplies." },
  { slug: "auto-parts", name: "Auto Parts", emoji: "🚗", image: "/images/cat-auto-parts.jpg", description: "Car parts and auto supplies." },
];

export function categoryName(slug: string): string {
  return PARTNER_CATEGORIES.find((c) => c.slug === slug)?.name ?? slug;
}

/** Photo for a category — used for place art and category cards. */
export function categoryImage(slug: string): string {
  return (
    PARTNER_CATEGORIES.find((c) => c.slug === slug)?.image ??
    "/images/cat-groceries.jpg"
  );
}

export interface DeliveryPartner {
  id: string;
  owner_id: string;
  name: string;
  category: string;
  description: string | null;
  address: string | null;
  city: string | null;
  hours: string | null;
  delivery_radius_miles: number | null;
  is_active: boolean;
  /** Owner attests this place does NOT offer its own delivery. */
  no_own_delivery: boolean;
  stripe_account_id: string | null;
  stripe_onboarding_complete: boolean;
  created_at: string;
  updated_at: string;
  menu_items?: DeliveryMenuItem[];
  owner?: DeliveryProfile | null;
}

export interface DeliveryMenuItem {
  id: string;
  partner_id: string;
  name: string;
  description: string | null;
  price_cents: number;
  category: string | null;
  is_available: boolean;
  created_at: string;
  updated_at: string;
  partner?: DeliveryPartner | null;
}

/** One delivery leg = one place in an order. A multi-place order
    splits into one leg per place, each with its own delivery fee.
    The customer offers the fee at checkout (never below the
    flat-rate floor) and can raise it for faster service; couriers
    claim the leg at the offered fee or bid lower to win it
    (see lib/delivery-bidding.ts). The agreed amount is what the
    courier earns from and what the customer ultimately pays for
    the leg — if a lower bid wins, the difference is refunded.
    A future multi-stop option can group legs under one courier;
    Phase 1 keeps legs independent (one courier per leg). */
export type DeliveryLegStatus = "pending" | "assigned" | "picked_up" | "delivered";

export const LEG_STATUS_LABELS: Record<DeliveryLegStatus, string> = {
  pending: "Waiting for a courier",
  assigned: "Courier assigned",
  picked_up: "Picked up",
  delivered: "Delivered",
};

export interface DeliveryLeg {
  id: string;
  order_id: string;
  partner_id: string;
  courier_id: string | null;
  status: DeliveryLegStatus;
  /** The delivery fee for this leg (what the customer was charged). */
  fee_cents: number;
  /** The customer's offered fee for this leg (same as fee_cents). */
  offered_fee_cents: number;
  /** The final agreed amount — the offered fee, or a lower winning
      bid. Null until a courier claims the leg or wins a bid. */
  agreed_fee_cents: number | null;
  /** Tip the customer left for this delivery, in cents. 0 until a
      tip flow is built — the courier's share applies to the fee
      plus any tip, so this is part of their total on the delivery. */
  tip_cents: number;
  /** Amount refunded to the customer when a lower bid won (0 otherwise). */
  refund_cents: number;
  /** Stripe refund id for the difference, when one was issued. */
  stripe_refund_id: string | null;
  /** Why a refund couldn't be issued, when one is owed. */
  refund_error: string | null;
  picked_up_at: string | null;
  delivered_at: string | null;
  created_at: string;
  updated_at: string;
  partner?: DeliveryPartner | null;
  courier?: DeliveryProfile | null;
}

/** One courier's binding bid to run a leg for less than the
    customer's offered fee. Bids are open until the leg is claimed
    or won; the lowest open bid wins when the order becomes ready. */
export type DeliveryLegBidStatus = "open" | "won" | "lost";

export interface DeliveryLegBid {
  id: string;
  leg_id: string;
  courier_id: string;
  bid_cents: number;
  status: DeliveryLegBidStatus;
  created_at: string;
  courier?: DeliveryProfile | null;
}

export type DeliveryOrderStatus =
  | "pending" // created, awaiting payment
  | "placed" // paid, waiting for the partner to accept
  | "accepted"
  | "preparing"
  | "ready" // ready for courier pickup
  | "picked_up"
  | "delivered"
  | "cancelled";

export const ORDER_STATUS_LABELS: Record<DeliveryOrderStatus, string> = {
  pending: "Payment pending",
  placed: "Placed — waiting for the place to accept",
  accepted: "Accepted",
  preparing: "Preparing",
  ready: "Ready for pickup",
  picked_up: "Picked up — on its way",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

/** The ordered steps of a successful order, for timelines. */
export const ORDER_FLOW: DeliveryOrderStatus[] = [
  "placed",
  "accepted",
  "preparing",
  "ready",
  "picked_up",
  "delivered",
];

export interface DeliveryAddress {
  name?: string | null;
  line1?: string | null;
  line2?: string | null;
  city?: string | null;
  state?: string | null;
  postal_code?: string | null;
}

export interface DeliveryOrder {
  id: string;
  customer_id: string;
  status: DeliveryOrderStatus;
  /** Menu prices only (before the service fee and delivery fees). */
  subtotal_cents: number;
  /** Service fee on the subtotal (see lib/delivery-pricing.ts). */
  markup_cents: number;
  /** Sum of the per-leg delivery fees. */
  delivery_fees_cents: number;
  /** subtotal + service fee + delivery fees. */
  total_cents: number;
  currency: string;
  delivery_address: DeliveryAddress | null;
  stripe_checkout_session_id: string | null;
  stripe_payment_intent_id: string | null;
  stripe_receipt_url: string | null;
  created_at: string;
  updated_at: string;
  order_items?: DeliveryOrderItem[];
  delivery_legs?: DeliveryLeg[];
  customer?: DeliveryProfile | null;
}

export interface DeliveryOrderItem {
  id: string;
  order_id: string;
  partner_id: string;
  menu_item_id: string | null;
  /** Snapshot at order time — the menu price/name can change later. */
  name: string;
  price_cents: number;
  quantity: number;
  created_at: string;
  partner?: DeliveryPartner | null;
}

export type DeliveryPayoutRole = "partner" | "courier";
export type DeliveryPayoutStatus = "owed" | "paid" | "failed";

export const PAYOUT_STATUS_LABELS: Record<DeliveryPayoutStatus, string> = {
  owed: "Owed",
  paid: "Paid",
  failed: "Failed — retry",
};

export interface DeliveryPayout {
  id: string;
  recipient_id: string;
  role: DeliveryPayoutRole;
  order_id: string | null;
  leg_id: string | null;
  /** Partner: menu-price subtotal for their leg. Courier: their share
      of the leg's agreed delivery amount (dollar amounts only — the
      split lives in config, never in the UI). */
  amount_cents: number;
  currency: string;
  status: DeliveryPayoutStatus;
  stripe_payout_id: string | null;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
  recipient?: DeliveryProfile | null;
  order?: DeliveryOrder | null;
  leg?: DeliveryLeg | null;
}

/** One line in the client-side cart (localStorage). */
export interface DeliveryCartLine {
  menu_item_id: string;
  partner_id: string;
  partner_name: string;
  name: string;
  price_cents: number;
  quantity: number;
}
