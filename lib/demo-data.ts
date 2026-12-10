import type { Bid, Category, Listing, Profile, TradeProposal } from "./types";

/**
 * Demo content shown when Supabase isn't configured yet.
 * Mirrors the listings and categories from the original static site
 * (onitmarket.com demo page) so the app renders something real
 * before the backend is connected.
 */

export const DEMO_CATEGORIES: Category[] = [
  { id: "demo-cat-electronics", slug: "electronics", name: "Electronics", emoji: "📱", description: "Phones, gadgets, TVs, and accessories." },
  { id: "demo-cat-home", slug: "home-goods", name: "Home Goods", emoji: "🏠", description: "Furniture, decor, and everyday essentials." },
  { id: "demo-cat-vehicles", slug: "vehicles", name: "Vehicles", emoji: "🚗", description: "Cars, trucks, and auto parts." },
  { id: "demo-cat-fashion", slug: "fashion", name: "Fashion", emoji: "👕", description: "Clothing, shoes, and personal style." },
  { id: "demo-cat-family", slug: "family", name: "Family", emoji: "🧸", description: "Kids, nursery, and everyday family needs." },
  { id: "demo-cat-office", slug: "office", name: "Office", emoji: "💼", description: "Work gear, desks, and productivity picks." },
  { id: "demo-cat-pets", slug: "pets", name: "Pets", emoji: "🐾", description: "Pet supplies, care, and accessories." },
  { id: "demo-cat-services", slug: "services", name: "Services", emoji: "🛠️", description: "Local help, repairs, and skilled work." },
  { id: "demo-cat-homes-for-sale", slug: "homes-for-sale", name: "Homes for Sale", emoji: "🏡", description: "Houses, condos, and land for sale." },
  { id: "demo-cat-homes-for-rent", slug: "homes-for-rent", name: "Homes for Rent", emoji: "🔑", description: "Houses, apartments, and rooms for rent." },
  { id: "demo-cat-rvs", slug: "rvs", name: "RVs & Campers", emoji: "🚐", description: "Motorhomes, travel trailers, and campers." },
  { id: "demo-cat-boats", slug: "boats", name: "Boats & Watercraft", emoji: "⛵", description: "Boats, jet skis, and watercraft." },
  { id: "demo-cat-motorcycles", slug: "motorcycles", name: "Motorcycles", emoji: "🏍️", description: "Motorcycles, dirt bikes, and parts." },
  { id: "demo-cat-atvs", slug: "atvs", name: "ATVs & Four Wheelers", emoji: "🛻", description: "ATVs, UTVs, and four wheelers." },
  { id: "demo-cat-e-bikes", slug: "e-bikes", name: "E-Bikes", emoji: "⚡", description: "Electric bikes and e-scooters." },
  { id: "demo-cat-sports", slug: "sports", name: "Sports & Outdoors", emoji: "⚽", description: "Sports gear, fitness, and outdoor equipment." },
  { id: "demo-cat-computers", slug: "computers", name: "Computers", emoji: "💻", description: "Laptops, desktops, parts, and accessories." },
  { id: "demo-cat-art", slug: "art", name: "Art", emoji: "🎨", description: "Paintings, prints, sculpture, and handmade art." },
  { id: "demo-cat-coins-collectibles", slug: "coins-collectibles", name: "Coins & Collectibles", emoji: "🪙", description: "Coins, stamps, and other collectibles." },
  { id: "demo-cat-trading-cards", slug: "trading-cards", name: "Trading Cards", emoji: "🃏", description: "Sports cards, trading card games, and collectible cards." },
  { id: "demo-cat-sports-memorabilia", slug: "sports-memorabilia", name: "Sports Memorabilia", emoji: "🏆", description: "Signed gear, jerseys, and sports collectibles." },
  { id: "demo-cat-comics-books", slug: "comics-books", name: "Comics & Books", emoji: "📚", description: "Comic books, graphic novels, and books." },
  { id: "demo-cat-antiques-vintage", slug: "antiques-vintage", name: "Antiques & Vintage", emoji: "🏺", description: "Antiques, vintage finds, and retro items." },
];

const DEMO_PROFILE = (id: string, username: string, displayName: string): Profile => ({
  id,
  username,
  display_name: displayName,
  avatar_url: null,
  bio: null,
  location: null,
  created_at: new Date().toISOString(),
});

export const DEMO_LISTINGS: Listing[] = [
  {
    id: "demo-1",
    seller_id: "demo-user-1",
    category_id: "demo-cat-vehicles",
    title: "Cordless Tool Set",
    description: "Example listing · Pickup or shipping",
    price_cents: 8500,
    currency: "USD",
    listing_type: "sale",
    condition: "Like new",
    location: "Local pickup or shipping",
    delivery_pickup: true,
    delivery_shipping: true,
    status: "active",
    trade_wanted: null,
    auction_starts_at: null,
    auction_ends_at: null,
    current_bid_cents: null,
    auction_winner_id: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    category: DEMO_CATEGORIES[2],
    seller: DEMO_PROFILE("demo-user-1", "demo-seller", "Demo Seller"),
    photos: [],
  },
  {
    id: "demo-2",
    seller_id: "demo-user-1",
    category_id: "demo-cat-vehicles",
    title: "Mountain Bike",
    description: "Example starting bid",
    price_cents: 6000,
    currency: "USD",
    listing_type: "auction",
    condition: "Good condition",
    location: "Local pickup",
    delivery_pickup: true,
    delivery_shipping: false,
    status: "active",
    trade_wanted: null,
    auction_starts_at: null,
    auction_ends_at: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
    current_bid_cents: 7200,
    auction_winner_id: null,
    // Demo of multi-type bidding: this seller takes money, items, or work.
    accepted_offer_types: ["money", "item", "work"],
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    category: DEMO_CATEGORIES[2],
    seller: DEMO_PROFILE("demo-user-1", "demo-seller", "Demo Seller"),
    photos: [],
  },
  {
    id: "demo-3",
    seller_id: "demo-user-2",
    category_id: "demo-cat-home",
    title: "Split Firewood",
    description: "Looking for tools or help",
    price_cents: null,
    currency: "USD",
    listing_type: "trade",
    condition: null,
    location: "Local pickup",
    delivery_pickup: true,
    delivery_shipping: false,
    status: "active",
    trade_wanted: "Tools or help",
    auction_starts_at: null,
    auction_ends_at: null,
    current_bid_cents: null,
    auction_winner_id: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    category: DEMO_CATEGORIES[1],
    seller: DEMO_PROFILE("demo-user-2", "demo-trader", "Demo Trader"),
    photos: [],
  },
  {
    id: "demo-4",
    seller_id: "demo-user-3",
    category_id: "demo-cat-services",
    title: "Handyman Help",
    description: "Example service listing",
    price_cents: null,
    currency: "USD",
    listing_type: "work",
    condition: null,
    location: "Local",
    delivery_pickup: false,
    delivery_shipping: false,
    status: "active",
    trade_wanted: null,
    auction_starts_at: null,
    auction_ends_at: null,
    current_bid_cents: null,
    auction_winner_id: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    category: DEMO_CATEGORIES[7],
    seller: DEMO_PROFILE("demo-user-3", "demo-handyman", "Demo Handyman"),
    photos: [],
  },
  {
    id: "demo-5",
    seller_id: "demo-user-2",
    category_id: "demo-cat-home",
    title: "Swap What You Have",
    description: "Offer something and request something back",
    price_cents: null,
    currency: "USD",
    listing_type: "trade",
    condition: null,
    location: "Local",
    delivery_pickup: true,
    delivery_shipping: false,
    status: "active",
    trade_wanted: "Something you need",
    auction_starts_at: null,
    auction_ends_at: null,
    current_bid_cents: null,
    auction_winner_id: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    category: DEMO_CATEGORIES[1],
    seller: DEMO_PROFILE("demo-user-2", "demo-trader", "Demo Trader"),
    photos: [],
  },
  {
    id: "demo-6",
    seller_id: "demo-user-3",
    category_id: "demo-cat-services",
    title: "Exchange Skills",
    description: "Trade your labor or service for another",
    price_cents: null,
    currency: "USD",
    listing_type: "work",
    condition: null,
    location: "Local",
    delivery_pickup: false,
    delivery_shipping: false,
    status: "active",
    trade_wanted: null,
    auction_starts_at: null,
    auction_ends_at: null,
    current_bid_cents: null,
    auction_winner_id: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    category: DEMO_CATEGORIES[7],
    seller: DEMO_PROFILE("demo-user-3", "demo-handyman", "Demo Handyman"),
    photos: [],
  },
  {
    id: "demo-7",
    seller_id: "demo-user-1",
    category_id: "demo-cat-electronics",
    title: "Vintage Film Camera",
    description: "Fully working 35mm camera with a 50mm lens.",
    price_cents: 10000,
    currency: "USD",
    listing_type: "auction",
    condition: "Good condition",
    location: "Local pickup",
    delivery_pickup: true,
    delivery_shipping: false,
    status: "sold",
    trade_wanted: null,
    auction_starts_at: null,
    auction_ends_at: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
    current_bid_cents: 18500,
    auction_winner_id: "demo-user-5",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    category: DEMO_CATEGORIES[0],
    seller: DEMO_PROFILE("demo-user-1", "demo-seller", "Demo Seller"),
    winner: DEMO_PROFILE("demo-user-5", "demo-collector", "Demo Collector"),
    photos: [],
  },
  {
    id: "demo-8",
    seller_id: "demo-user-2",
    category_id: "demo-cat-home",
    title: "Moving Boxes — Free",
    description: "Example free listing · Free to a good home, local pickup",
    price_cents: 0,
    currency: "USD",
    listing_type: "sale",
    condition: "Good condition",
    location: "Local pickup",
    delivery_pickup: true,
    delivery_shipping: false,
    status: "active",
    trade_wanted: null,
    auction_starts_at: null,
    auction_ends_at: null,
    current_bid_cents: null,
    auction_winner_id: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    category: DEMO_CATEGORIES[1],
    seller: DEMO_PROFILE("demo-user-2", "demo-trader", "Demo Trader"),
    photos: [],
  },
];

/** Demo bids, keyed by listing id (highest first). */
export const DEMO_BIDS: Record<string, Bid[]> = {
  "demo-2": [
    {
      id: "demo-bid-2",
      listing_id: "demo-2",
      bidder_id: "demo-user-5",
      amount_cents: 7200,
      bid_type: "money",
      created_at: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
      bidder: DEMO_PROFILE("demo-user-5", "demo-collector", "Demo Collector"),
    },
    {
      id: "demo-bid-1b",
      listing_id: "demo-2",
      bidder_id: "demo-user-4",
      amount_cents: 0,
      bid_type: "item",
      item_title: "Vintage toolbox, full of tools",
      item_description: "Old but solid — every drawer works.",
      created_at: new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString(),
      bidder: DEMO_PROFILE("demo-user-4", "demo-bidder", "Demo Bidder"),
    },
    {
      id: "demo-bid-1",
      listing_id: "demo-2",
      bidder_id: "demo-user-4",
      amount_cents: 6500,
      bid_type: "money",
      created_at: new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString(),
      bidder: DEMO_PROFILE("demo-user-4", "demo-bidder", "Demo Bidder"),
    },
  ],
  "demo-7": [
    {
      id: "demo-bid-5",
      listing_id: "demo-7",
      bidder_id: "demo-user-5",
      amount_cents: 18500,
      created_at: new Date(Date.now() - 26 * 60 * 60 * 1000).toISOString(),
      bidder: DEMO_PROFILE("demo-user-5", "demo-collector", "Demo Collector"),
    },
    {
      id: "demo-bid-4",
      listing_id: "demo-7",
      bidder_id: "demo-user-4",
      amount_cents: 15000,
      created_at: new Date(Date.now() - 27 * 60 * 60 * 1000).toISOString(),
      bidder: DEMO_PROFILE("demo-user-4", "demo-bidder", "Demo Bidder"),
    },
    {
      id: "demo-bid-3",
      listing_id: "demo-7",
      bidder_id: "demo-user-4",
      amount_cents: 12000,
      created_at: new Date(Date.now() - 30 * 60 * 60 * 1000).toISOString(),
      bidder: DEMO_PROFILE("demo-user-4", "demo-bidder", "Demo Bidder"),
    },
  ],
};

/** Demo trade proposals, keyed by listing id. */
export const DEMO_TRADES: Record<string, TradeProposal[]> = {
  "demo-3": [
    {
      id: "demo-trade-1",
      listing_id: "demo-3",
      proposer_id: "demo-user-4",
      trade_type: "item-for-item",
      offer_title: "Cordless drill",
      offer_description: "18V drill with two batteries, good condition.",
      message: "Saw you're looking for tools — interested in the firewood?",
      status: "proposed",
      counter_of: null,
      created_at: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
      updated_at: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
      proposer: DEMO_PROFILE("demo-user-4", "demo-bidder", "Demo Bidder"),
    },
  ],
  "demo-5": [
    {
      id: "demo-trade-2",
      listing_id: "demo-5",
      proposer_id: "demo-user-5",
      trade_type: "work-for-work",
      offer_title: "Yard work help",
      offer_description: "A Saturday of yard work and hauling.",
      message: "Happy to trade a day of yard work for your old bike.",
      status: "accepted",
      counter_of: null,
      created_at: new Date(Date.now() - 26 * 60 * 60 * 1000).toISOString(),
      updated_at: new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString(),
      proposer: DEMO_PROFILE("demo-user-5", "demo-collector", "Demo Collector"),
    },
  ],
};

/** Emoji art for demo listings (mirrors the original site). */
export const DEMO_ART: Record<string, string> = {
  "demo-1": "🛠️",
  "demo-2": "🚲",
  "demo-3": "🪵",
  "demo-4": "🧰",
  "demo-5": "🔄",
  "demo-6": "🤝",
  "demo-7": "📷",
  "demo-8": "🎁",
};

/** Photos for demo listings, so every listing card shows a real image. */
export const DEMO_PHOTOS: Record<string, string> = {
  "demo-1": "/images/demo-tools.webp",
  "demo-2": "/images/trade-work.webp",
  "demo-3": "/images/demo-firewood.webp",
  "demo-4": "/images/trade-skills.webp",
  "demo-5": "/images/trade-swap.webp",
  "demo-6": "/images/demo-skills.webp",
  "demo-7": "/images/hero-market.webp",
};

/**
 * Money amounts, exact. Always two decimals ("$25.00", "$23.50",
 * "$1.50", "$24.96") — never rounded away. Rounding money to
 * whole dollars misrepresents what a buyer paid and what a
 * seller receives (on Dec 8 2026 the order page showed "$24"
 * for a $23.50 payout and "$2" for a $1.50 fee, which read as a
 * payout error when the money was actually correct).
 */
export function formatPrice(cents: number | null, currency = "USD"): string {
  if (cents === null || cents === undefined) return "";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

export function priceLabel(listing: Listing): string {
  if (listing.listing_type === "trade") return "Trade";
  if (listing.listing_type === "work") return "Exchange";
  if (listing.listing_type === "auction") {
    // A job auction is work that needs doing: the price is the
    // poster's budget (when they set one).
    if ((listing.listing_kind ?? "item") === "job") {
      if (listing.price_cents !== null && listing.price_cents !== undefined)
        return `Budget ${formatPrice(listing.price_cents)}`;
      return "Bid to do this job";
    }
    const current =
      listing.current_bid_cents !== null && listing.current_bid_cents !== undefined
        ? listing.current_bid_cents
        : listing.price_cents;
    if (current === null) return "Make a bid";
    return `${formatPrice(current)}+`;
  }
  if (listing.price_cents === null) return "Make an offer";
  if (listing.price_cents === 0) return "Free";
  return formatPrice(listing.price_cents);
}

/**
 * A "free stuff" listing: a fixed-price sale listed for $0. Free
 * listings never go through card checkout — the buyer messages the
 * seller to arrange pickup instead.
 */
export function isFreeListing(listing: Listing): boolean {
  return listing.listing_type === "sale" && listing.price_cents === 0;
}

export function typePill(listing: Listing): string {
  switch (listing.listing_type) {
    case "sale":
      return "BUY NOW";
    case "auction":
      return (listing.listing_kind ?? "item") === "job"
        ? "JOB AUCTION"
        : "TIMED AUCTION";
    case "trade":
      return "TRADE WANTED";
    case "work":
      return "SERVICE";
  }
}
