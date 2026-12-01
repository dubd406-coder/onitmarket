export type ListingType = "sale" | "auction" | "trade" | "work";
export type ListingStatus = "active" | "sold" | "paused" | "archived";
export type OfferType = "cash" | "trade" | "work";
export type OfferStatus =
  | "pending"
  | "accepted"
  | "declined"
  | "countered"
  | "withdrawn";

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
}

export interface ListingPhoto {
  id: string;
  listing_id: string;
  storage_path: string;
  url: string;
  position: number;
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
  amount_cents: number;
  created_at: string;
  bidder?: Profile | null;
  listing?: Listing | null;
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
}
