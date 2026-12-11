export type ListingType = "sale" | "auction" | "trade" | "work";
export type ListingStatus = "active" | "sold" | "paused" | "archived";
export type OfferType = "cash" | "trade" | "work" | "combo";
export type OfferStatus =
  | "pending"
  | "accepted"
  | "declined"
  | "countered"
  | "withdrawn";

/**
 * What a seller will take for a listing (migration 011).
 * "money" = cash, "item" = a trade item, "work" = labor/services.
 * A combo bid combines two of them (cash + item, cash + work,
 * item + work). A listing with no value stored yet (migration not
 * run) behaves as money-only.
 */
export type OfferKind = "money" | "item" | "work";
export type BidType = "money" | "item" | "work" | "combo";
/** "item" = auctioning a thing; "job" = auctioning work that needs doing. */
export type ListingKind = "item" | "job";

export interface Category {
  id: string;
  slug: string;
  name: string;
  emoji: string;
  description: string | null;
}

export interface Profile {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  location: string | null;
  created_at: string;
  /** Stripe Connect Express account id (Phase 2); null until onboarding starts. */
  stripe_account_id?: string | null;
  /** True once Stripe reports the Connect account can take charges. */
  stripe_onboarding_complete?: boolean;
  /** Deals this seller has completed (Phase 2b, kept by a trigger). */
  completed_deals_count?: number;
}

export interface ListingPhoto {
  id: string;
  listing_id: string;
  storage_path: string;
  url: string;
  position: number;
}

/** A promotion purchase (Phase 5C): one flat-fee boost of a listing. */
export type PromotionStatus = "pending" | "paid";

export interface Promotion {
  id: string;
  listing_id: string;
  seller_id: string;
  /** Flat fee paid, in cents (default $5). */
  amount_cents: number;
  /** Days this purchase buys (default 7). */
  duration_days: number;
  stripe_checkout_session_id: string | null;
  status: PromotionStatus;
  /** The window this purchase covers; null until the webhook
      activates the promotion on payment. */
  starts_at: string | null;
  ends_at: string | null;
  created_at: string;
  updated_at: string;
  listing?: Listing | null;
}

export interface Listing {
  id: string;
  seller_id: string;
  category_id: string | null;
  title: string;
  description: string | null;
  price_cents: number | null;
  currency: string;
  listing_type: ListingType;
  condition: string | null;
  location: string | null;
  delivery_pickup: boolean;
  delivery_shipping: boolean;
  status: ListingStatus;
  trade_wanted: string | null;
  auction_starts_at: string | null;
  auction_ends_at: string | null;
  /** Denormalized top bid (kept fresh by a DB trigger); null = no bids yet. */
  current_bid_cents: number | null;
  /** Set when an ended auction is finalized; null until then. */
  auction_winner_id: string | null;
  /** Which kinds of bids the seller accepts (migration 011).
      Absent (migration not run yet) means money-only. */
  accepted_offer_types?: OfferKind[] | null;
  /** "item" (default) or "job" — a job auction is work that needs
      doing, and workers bid their price to do it. */
  listing_kind?: ListingKind | null;
  /** True once a mixed/job auction has ended and is waiting for the
      seller to pick the winning bid. */
  awaiting_seller_choice?: boolean | null;
  /** The bid the seller (or the clock) picked as the winner. */
  winning_bid_id?: string | null;
  /** Promoted listings (Phase 5C): the listing is boosted to the
      top of browse/search/homepage while this is in the future.
      Null = never promoted. Expired promotions drop back on their
      own — nothing has to unset the column. */
  promoted_until?: string | null;
  /** True when an auction ended below its reserve price — no sale
      (migration 017). Public outcome only; the reserve amount
      itself lives in the owner-only auction_reserves table and
      is never shown to buyers. */
  reserve_not_met?: boolean | null;
  created_at: string;
  updated_at: string;
  category?: Category | null;
  seller?: Profile | null;
  photos?: ListingPhoto[];
  winner?: Profile | null;
}

export interface Offer {
  id: string;
  listing_id: string;
  buyer_id: string;
  amount_cents: number | null;
  message: string | null;
  offer_type: OfferType;
  status: OfferStatus;
  created_at: string;
  updated_at: string;
  listing?: Listing | null;
  buyer?: Profile | null;
}

export interface Message {
  id: string;
  listing_id: string;
  sender_id: string;
  recipient_id: string;
  body: string;
  created_at: string;
  read_at: string | null;
  sender?: Profile | null;
  recipient?: Profile | null;
  listing?: Listing | null;
}

export interface Bid {
  id: string;
  listing_id: string;
  bidder_id: string;
  /**
   * Cash amount of the bid. For money bids this is the bid; for combo
   * bids the cash part; for item/work bids 0; for job-auction bids
   * the worker's price to do the job.
   */
  amount_cents: number;
  /** "money" (default when absent), "item", "work", or "combo". */
  bid_type?: BidType;
  /** Item offered (item and combo bids). */
  item_title?: string | null;
  item_description?: string | null;
  /** Work offered (work and combo bids). */
  work_description?: string | null;
  /** Optional note from the bidder (job quotes, combo details). */
  message?: string | null;
  /** Outcome once a winner is decided (migration 017). Absent on
      rows written before the migration — treat as "open". */
  status?: "open" | "won" | "lost";
  created_at: string;
  bidder?: Profile | null;
  listing?: Listing | null;
}

/**
 * A seller's reserve price on an auction (migration 017). The
 * amount is owner-only: this row must never be sent to buyers —
 * they only see "Reserve met" / "Reserve not met".
 */
export interface AuctionReserve {
  listing_id: string;
  seller_id: string;
  /** Active, paid-for reserve in cents; null = none in force. */
  reserve_cents: number | null;
  /** Asked-for reserve awaiting the $1 fee payment. */
  pending_reserve_cents: number | null;
  stripe_checkout_session_id: string | null;
  created_at: string;
  updated_at: string;
}

export type TradeType = "item-for-item" | "item-for-work" | "work-for-work";
export type TradeStatus =
  | "proposed"
  | "accepted"
  | "declined"
  | "countered"
  | "completed"
  | "withdrawn";

export interface TradeProposal {
  id: string;
  listing_id: string;
  proposer_id: string;
  trade_type: TradeType;
  offer_title: string;
  offer_description: string | null;
  message: string | null;
  status: TradeStatus;
  /** When this proposal is a counter, the id of the proposal it answers. */
  counter_of: string | null;
  created_at: string;
  updated_at: string;
  listing?: Listing | null;
  proposer?: Profile | null;
}

export interface AppNotification {
  id: string;
  user_id: string;
  type: string;
  title: string;
  body: string | null;
  listing_id: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
  listing?: Listing | null;
}

export type OrderStatus =
  | "pending"
  | "paid"
  | "shipped"
  | "delivered"
  | "completed"
  | "cancelled"
  | "refunded";

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: "Payment pending",
  paid: "Paid",
  shipped: "Shipped",
  delivered: "Delivered",
  completed: "Completed",
  cancelled: "Cancelled",
  refunded: "Refunded",
};

/** The ordered steps of a successful order, for timelines. */
export const ORDER_FLOW: OrderStatus[] = [
  "paid",
  "shipped",
  "delivered",
  "completed",
];

export interface Order {
  id: string;
  listing_id: string;
  buyer_id: string;
  seller_id: string;
  /** Full amount the buyer pays. */
  amount_cents: number;
  /** ONIT platform fee (PLATFORM_FEE_PERCENT of amount_cents). */
  platform_fee_cents: number;
  /** What the seller receives (amount - fee). */
  seller_amount_cents: number;
  currency: string;
  status: OrderStatus;
  stripe_checkout_session_id: string | null;
  stripe_payment_intent_id: string | null;
  stripe_receipt_url: string | null;
  /** Shipment proof (Phase 2b): carrier + tracking number. */
  tracking_carrier: string | null;
  tracking_number: string | null;
  shipped_at: string | null;
  /** Payout state (Phase 2b): held until the payout rule releases it. */
  payout_status: PayoutStatus;
  payout_released_at: string | null;
  stripe_payout_id: string | null;
  /** Buyer's mailing address, confirmed at card checkout. */
  shipping_address: ShippingAddress | null;
  created_at: string;
  updated_at: string;
  listing?: Listing | null;
  buyer?: Profile | null;
  seller?: Profile | null;
}

/** Payout states (Phase 2b): held → released → paid, or failed. */
export type PayoutStatus = "held" | "released" | "paid" | "failed";

export const PAYOUT_STATUS_LABELS: Record<PayoutStatus, string> = {
  held: "Held",
  released: "Released",
  paid: "Paid",
  failed: "Failed",
};

/** Buyer mailing address as collected by Stripe Checkout. */
export interface ShippingAddress {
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

/** Listing shape used by forms (create / edit). */
export interface ListingFormValues {
  title: string;
  description: string;
  price: string;
  category_id: string;
  listing_type: ListingType;
  condition: string;
  location: string;
  delivery_pickup: boolean;
  delivery_shipping: boolean;
  trade_wanted: string;
  auction_starts_at: string;
  auction_ends_at: string;
  /** Which kinds of bids the seller will take (sale + auction). */
  accepted_offer_types: OfferKind[];
  /** "item" (default) or "job" for auctions of work that needs doing. */
  listing_kind: ListingKind;
}
