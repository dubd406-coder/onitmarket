/**
 * Dropshipping catalog (Phase 5B) — supplier abstraction for the
 * in-app catalog.
 *
 * STATUS: PREVIEW. No supplier has been joined yet and no supplier
 * is connected. Every product in EXAMPLE_PRODUCTS is a clearly
 * labeled EXAMPLE: the supplier cost and the catalog price are
 * made-up examples that illustrate the 15–30% markup range from
 * the plan — they are not live prices, not live inventory, and
 * nothing here can be bought or checked out. A product only
 * becomes live when Derrick creates that supplier account (his
 * business info — Gizmo can't apply for him) and the supplier is
 * wired up here with its API key in env vars only.
 *
 * Rules (from SUPER_APP_PLAN.md):
 * - In-app-checkout dropshipping uses AliExpress / CJdropshipping /
 *   Zendrop / Spocket ONLY. Amazon and Temu retail sites PROHIBIT
 *   retail dropshipping (no shipping Amazon/Temu boxes to
 *   customers), so they are never dropship suppliers here — they
 *   belong to Partner Deals (affiliate links) only.
 * - Zero inventory, zero warehouses, zero customer shipping on
 *   ONIT's side: the supplier ships directly to the buyer.
 * - No supplier API key, credential, or tracking ID goes into the
 *   code or a commit — credentials live in env vars only.
 * - Catalog prices are set from the supplier's live cost plus
 *   ONIT's margin once a supplier is connected — never hard-code
 *   a live price.
 */

export type DropShipProviderId =
  | "cjdropshipping"
  | "aliexpress"
  | "zendrop"
  | "spocket";

/** Connection state for a supplier. Only "not-connected" exists today. */
export type DropShipStatus = "not-connected" | "connected";

export interface DropShipProvider {
  id: DropShipProviderId;
  name: string;
  tagline: string;
  description: string;
  /** Typical margin range from the plan — not a promise. */
  marginNote: string;
  status: DropShipStatus;
  /** Official supplier homepage, or null when the URL isn't confirmed. */
  programUrl: string | null;
  /** What has to happen before this supplier can go live. */
  applicationNote: string;
}

export const DROPSHIP_PROVIDERS: DropShipProvider[] = [
  {
    id: "cjdropshipping",
    name: "CJdropshipping",
    tagline: "CJdropshipping",
    description:
      "Sourcing, warehousing, and worldwide fulfillment — the workhorse supplier for the catalog.",
    marginNote: "Typically 15–30% markup on catalog goods",
    status: "not-connected",
    programUrl: "https://cjdropshipping.com/",
    applicationNote:
      "Derrick creates the CJdropshipping supplier account with the business info; its API key goes in env vars only.",
  },
  {
    id: "aliexpress",
    name: "AliExpress",
    tagline: "AliExpress Dropshipping API",
    description:
      "Direct-from-factory goods with a dropshipping API — the widest catalog of the four suppliers.",
    marginNote: "Typically 15–30% markup on catalog goods",
    status: "not-connected",
    programUrl: null,
    applicationNote:
      "Derrick creates the AliExpress dropshipping access with the business info; its API key goes in env vars only.",
  },
  {
    id: "zendrop",
    name: "Zendrop",
    tagline: "Zendrop",
    description:
      "US-based fulfillment with custom branding — faster shipping for US buyers.",
    marginNote: "Typically 15–30% markup on catalog goods",
    status: "not-connected",
    programUrl: "https://www.zendrop.com/",
    applicationNote:
      "Derrick creates the Zendrop supplier account with the business info; its API key goes in env vars only.",
  },
  {
    id: "spocket",
    name: "Spocket",
    tagline: "Spocket",
    description:
      "Vetted US and EU suppliers with fast shipping — quality-checked products for the catalog.",
    marginNote: "Typically 15–30% markup on catalog goods",
    status: "not-connected",
    programUrl: "https://www.spocket.co/",
    applicationNote:
      "Derrick creates the Spocket supplier account with the business info; its API key goes in env vars only.",
  },
];

export function getDropShipProvider(id: DropShipProviderId): DropShipProvider {
  return DROPSHIP_PROVIDERS.find((p) => p.id === id) ?? DROPSHIP_PROVIDERS[0];
}

/**
 * One product in the dropshipping catalog.
 *
 * `isExample` is always true until a supplier is connected. The
 * example supplier cost and example catalog price only illustrate
 * the margin — they are NOT live prices and must never be shown
 * as if they were. There is no checkout on an example product.
 */
export interface DropShipProduct {
  id: string;
  providerId: DropShipProviderId;
  title: string;
  description: string;
  category: string;
  exampleCostCents: number;
  examplePriceCents: number;
  emoji: string;
  isExample: true;
}

/** Overall catalog state — "preview" until the first supplier connects. */
export const DROPSHIP_STATUS = "preview" as const;

/**
 * EXAMPLE PRODUCTS ONLY. No live prices, no live inventory, no
 * checkout. Replace with live supplier data when a supplier is
 * approved and connected — never by editing these prices into
 * "real" ones.
 */
export const EXAMPLE_PRODUCTS: DropShipProduct[] = [
  {
    id: "example-cj-earbuds",
    providerId: "cjdropshipping",
    title: "Wireless Earbuds with Charging Case",
    description:
      "Example product — compact wireless earbuds with a charging case and 20-hour total playtime.",
    category: "Electronics",
    exampleCostCents: 1200,
    examplePriceCents: 1500,
    emoji: "🎧",
    isExample: true,
  },
  {
    id: "example-cj-backpack",
    providerId: "cjdropshipping",
    title: "Water-Resistant Travel Backpack",
    description:
      "Example product — 25L travel backpack with a padded laptop sleeve and USB charging port.",
    category: "Fashion",
    exampleCostCents: 2000,
    examplePriceCents: 2500,
    emoji: "🎒",
    isExample: true,
  },
  {
    id: "example-aliexpress-watch",
    providerId: "aliexpress",
    title: "Minimalist Analog Watch",
    description:
      "Example product — clean minimalist watch with a leather strap and water resistance.",
    category: "Fashion",
    exampleCostCents: 800,
    examplePriceCents: 1000,
    emoji: "⌚",
    isExample: true,
  },
  {
    id: "example-aliexpress-lights",
    providerId: "aliexpress",
    title: "LED Strip Lights, 16 ft",
    description:
      "Example product — color-changing LED strip lights with remote and app control.",
    category: "Home Goods",
    exampleCostCents: 600,
    examplePriceCents: 800,
    emoji: "💡",
    isExample: true,
  },
  {
    id: "example-zendrop-mug",
    providerId: "zendrop",
    title: "Ceramic Coffee Mug Set",
    description:
      "Example product — set of two ceramic mugs, shipped fast from a US supplier.",
    category: "Home Goods",
    exampleCostCents: 1000,
    examplePriceCents: 1300,
    emoji: "☕",
    isExample: true,
  },
  {
    id: "example-zendrop-blanket",
    providerId: "zendrop",
    title: "Weighted Throw Blanket",
    description:
      "Example product — soft weighted throw blanket, shipped fast from a US supplier.",
    category: "Home Goods",
    exampleCostCents: 1800,
    examplePriceCents: 2200,
    emoji: "🧣",
    isExample: true,
  },
  {
    id: "example-spocket-bottle",
    providerId: "spocket",
    title: "Insulated Steel Water Bottle",
    description:
      "Example product — vacuum-insulated steel bottle from a vetted US supplier.",
    category: "Sports & Outdoors",
    exampleCostCents: 900,
    examplePriceCents: 1200,
    emoji: "🧴",
    isExample: true,
  },
  {
    id: "example-spocket-yogamat",
    providerId: "spocket",
    title: "Eco Yoga Mat",
    description:
      "Example product — non-slip eco yoga mat from a vetted EU supplier.",
    category: "Sports & Outdoors",
    exampleCostCents: 1400,
    examplePriceCents: 1800,
    emoji: "🧘",
    isExample: true,
  },
];
