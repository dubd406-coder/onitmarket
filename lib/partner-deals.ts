/**
 * Partner Deals (Phase 5A) — provider abstraction for the affiliate
 * aggregator feed.
 *
 * STATUS: PREVIEW. No affiliate program has been joined yet and no
 * provider is connected. Every deal in EXAMPLE_DEALS is a clearly
 * labeled EXAMPLE: the prices are made-up examples, not live prices,
 * and there are no affiliate links, tracking IDs, or API keys
 * anywhere in the code. A deal only becomes live when Derrick
 * applies to that program (his business + tax info — Gizmo can't
 * apply for him) and the provider is wired up here.
 *
 * Rules (from SUPER_APP_PLAN.md):
 * - Amazon/eBay ToS: prices must be pulled live via API once a
 *   provider is connected — never hard-code a live price and never
 *   disguise a partner deal as ONIT's own checkout. Partner
 *   purchases happen on the partner's site, under their terms.
 * - Amazon PA-API needs 3 qualifying sales through Associates
 *   links BEFORE API access is granted.
 * - Commission rates below are the best-case ranges from the plan
 *   and vary by category and volume — they are not a promise.
 */

export type PartnerId = "amazon" | "temu" | "aliexpress" | "tiktok" | "ebay";

/** Connection state for a partner. Only "not-connected" exists today. */
export type PartnerStatus = "not-connected" | "connected";

export interface PartnerProvider {
  id: PartnerId;
  name: string;
  tagline: string;
  description: string;
  /** Best-case commission range from the plan — not a promise. */
  commissionNote: string;
  status: PartnerStatus;
  /** Official program homepage, or null when the URL isn't confirmed. */
  programUrl: string | null;
  /** What has to happen before this provider can go live. */
  applicationNote: string;
}

export const PARTNER_PROVIDERS: PartnerProvider[] = [
  {
    id: "amazon",
    name: "Amazon",
    tagline: "Amazon Associates",
    description:
      "The world's biggest store — electronics, home goods, and just about everything else.",
    commissionNote: "Typically 1–10% by category",
    status: "not-connected",
    programUrl: "https://affiliate-program.amazon.com/",
    applicationNote:
      "Derrick applies to Amazon Associates with the business info. PA-API access needs 3 qualifying sales through Associates links first.",
  },
  {
    id: "ebay",
    name: "eBay",
    tagline: "eBay Partner Network",
    description:
      "New and used finds, collectibles, and parts — a natural fit next to ONIT's own marketplace.",
    commissionNote: "Typically 1–4%",
    status: "not-connected",
    programUrl: "https://partnernetwork.ebay.com/",
    applicationNote:
      "Derrick applies to the eBay Partner Network with the business info.",
  },
  {
    id: "aliexpress",
    name: "AliExpress",
    tagline: "AliExpress Portals",
    description:
      "Direct-from-factory prices on gadgets, home goods, and accessories.",
    commissionNote: "Typically 3–9%, up to 50%+ on select hot offers",
    status: "not-connected",
    programUrl: "https://portals.aliexpress.com/",
    applicationNote:
      "Derrick applies to AliExpress Portals with the business info.",
  },
  {
    id: "temu",
    name: "Temu",
    tagline: "Temu Affiliate (via Impact)",
    description:
      "Deep-discount deals on everyday items, mostly for new shoppers.",
    commissionNote: "Typically 10–30% on new-user orders + download bonuses",
    status: "not-connected",
    programUrl: null,
    applicationNote:
      "Derrick applies to the Temu affiliate program (run through Impact) with the business info.",
  },
  {
    id: "tiktok",
    name: "TikTok Shop",
    tagline: "TikTok Shop Affiliate",
    description:
      "Trending products from creators and sellers, with commissions set by each seller.",
    commissionNote: "Typically 5–20%+, set by individual sellers",
    status: "not-connected",
    programUrl: null,
    applicationNote:
      "Derrick applies to the TikTok Shop Affiliate program with the business info.",
  },
];

export function getProvider(id: PartnerId): PartnerProvider {
  return PARTNER_PROVIDERS.find((p) => p.id === id) ?? PARTNER_PROVIDERS[0];
}

/**
 * One deal in the Partner Deals feed.
 *
 * `isExample` is always true until a provider is connected. Example
 * prices are illustrative only — they are NOT live prices and must
 * never be shown as if they were. There is no outbound link on an
 * example deal: nothing to buy, no affiliate tracking.
 */
export interface PartnerDeal {
  id: string;
  providerId: PartnerId;
  title: string;
  description: string;
  category: string;
  examplePriceCents: number;
  exampleOriginalPriceCents: number | null;
  emoji: string;
  isExample: true;
}

/** Overall feed state — "preview" until the first provider connects. */
export const PARTNER_DEALS_STATUS = "preview" as const;

/**
 * EXAMPLE DEALS ONLY. No live prices, no affiliate links, no
 * tracking. Replace with live provider data when a program is
 * approved and connected — never by editing these prices into
 * "real" ones.
 */
export const EXAMPLE_DEALS: PartnerDeal[] = [
  {
    id: "example-amazon-headphones",
    providerId: "amazon",
    title: "Wireless Noise-Cancelling Headphones",
    description:
      "Example deal — over-ear headphones with active noise cancelling and a 30-hour battery.",
    category: "Electronics",
    examplePriceCents: 8999,
    exampleOriginalPriceCents: 12999,
    emoji: "🎧",
    isExample: true,
  },
  {
    id: "example-amazon-speaker",
    providerId: "amazon",
    title: "Portable Bluetooth Speaker",
    description:
      "Example deal — waterproof portable speaker with 24-hour playtime.",
    category: "Electronics",
    examplePriceCents: 4999,
    exampleOriginalPriceCents: null,
    emoji: "🔊",
    isExample: true,
  },
  {
    id: "example-ebay-camera",
    providerId: "ebay",
    title: "Vintage Film Camera",
    description:
      "Example deal — fully working 35mm camera with a 50mm lens, from a collector.",
    category: "Electronics",
    examplePriceCents: 12500,
    exampleOriginalPriceCents: null,
    emoji: "📷",
    isExample: true,
  },
  {
    id: "example-ebay-watch",
    providerId: "ebay",
    title: "Classic Mechanical Watch",
    description:
      "Example deal — a well-kept mechanical watch, serviced and running.",
    category: "Fashion",
    examplePriceCents: 18900,
    exampleOriginalPriceCents: 24900,
    emoji: "⌚",
    isExample: true,
  },
  {
    id: "example-aliexpress-lamp",
    providerId: "aliexpress",
    title: "LED Desk Lamp with Wireless Charger",
    description:
      "Example deal — adjustable desk lamp with a built-in phone charging pad.",
    category: "Home Goods",
    examplePriceCents: 1999,
    exampleOriginalPriceCents: 3499,
    emoji: "💡",
    isExample: true,
  },
  {
    id: "example-aliexpress-bottle",
    providerId: "aliexpress",
    title: "Insulated Stainless Steel Bottle",
    description:
      "Example deal — 32 oz vacuum-insulated bottle, keeps drinks cold for 24 hours.",
    category: "Sports & Outdoors",
    examplePriceCents: 1299,
    exampleOriginalPriceCents: null,
    emoji: "🧴",
    isExample: true,
  },
  {
    id: "example-temu-mat",
    providerId: "temu",
    title: "Non-Slip Yoga Mat",
    description:
      "Example deal — thick cushioned yoga mat with a carry strap.",
    category: "Sports & Outdoors",
    examplePriceCents: 999,
    exampleOriginalPriceCents: 1999,
    emoji: "🧘",
    isExample: true,
  },
  {
    id: "example-temu-organizer",
    providerId: "temu",
    title: "Stackable Closet Organizers (Set of 4)",
    description:
      "Example deal — foldable storage boxes to tidy up a closet or shelf.",
    category: "Home Goods",
    examplePriceCents: 1499,
    exampleOriginalPriceCents: null,
    emoji: "🧺",
    isExample: true,
  },
  {
    id: "example-tiktok-watch",
    providerId: "tiktok",
    title: "Smart Watch with Fitness Tracking",
    description:
      "Example deal — trending smart watch with heart-rate and sleep tracking.",
    category: "Electronics",
    examplePriceCents: 3999,
    exampleOriginalPriceCents: 5999,
    emoji: "⌚",
    isExample: true,
  },
  {
    id: "example-tiktok-backpack",
    providerId: "tiktok",
    title: "Everyday Travel Backpack",
    description:
      "Example deal — water-resistant backpack with a laptop sleeve and USB port.",
    category: "Fashion",
    examplePriceCents: 2999,
    exampleOriginalPriceCents: null,
    emoji: "🎒",
    isExample: true,
  },
];

export function getDealsByProvider(
  providerId: PartnerId | "all"
): PartnerDeal[] {
  if (providerId === "all") return EXAMPLE_DEALS;
  return EXAMPLE_DEALS.filter((d) => d.providerId === providerId);
}
