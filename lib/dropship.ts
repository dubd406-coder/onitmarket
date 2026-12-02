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
    examplePriceCents: 750,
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
  // --- Expanded catalog (Dec 2, 2026): 32 more examples, 40 total,
  // spanning the site's categories. Same rules as above: example
  // cost/price only, 15–30% margin, no live prices, no checkout. ---
  {
    id: "example-cj-speaker",
    providerId: "cjdropshipping",
    title: "Portable Bluetooth Speaker",
    description:
      "Example product — waterproof portable speaker with 12-hour battery and deep bass.",
    category: "Electronics",
    exampleCostCents: 1500,
    examplePriceCents: 1900,
    emoji: "🔊",
    isExample: true,
  },
  {
    id: "example-cj-lamp",
    providerId: "cjdropshipping",
    title: "Smart LED Desk Lamp",
    description:
      "Example product — dimmable smart desk lamp with adjustable color temperature.",
    category: "Home Goods",
    exampleCostCents: 900,
    examplePriceCents: 1150,
    emoji: "💡",
    isExample: true,
  },
  {
    id: "example-cj-grooming",
    providerId: "cjdropshipping",
    title: "Pet Grooming Kit",
    description:
      "Example product — pet grooming kit with clippers, brush, and nail trimmer.",
    category: "Pets",
    exampleCostCents: 700,
    examplePriceCents: 900,
    emoji: "🐶",
    isExample: true,
  },
  {
    id: "example-cj-laptopstand",
    providerId: "cjdropshipping",
    title: "Aluminum Laptop Stand",
    description:
      "Example product — adjustable aluminum laptop stand for desk or couch use.",
    category: "Computers",
    exampleCostCents: 1100,
    examplePriceCents: 1400,
    emoji: "💻",
    isExample: true,
  },
  {
    id: "example-cj-bands",
    providerId: "cjdropshipping",
    title: "Resistance Bands Set",
    description:
      "Example product — 5-piece resistance band set with handles and door anchor.",
    category: "Sports & Outdoors",
    exampleCostCents: 500,
    examplePriceCents: 650,
    emoji: "🏋️",
    isExample: true,
  },
  {
    id: "example-cj-carmount",
    providerId: "cjdropshipping",
    title: "Car Phone Mount + Fast Charger",
    description:
      "Example product — dashboard car phone mount with built-in fast charger.",
    category: "Vehicles",
    exampleCostCents: 600,
    examplePriceCents: 780,
    emoji: "🚗",
    isExample: true,
  },
  {
    id: "example-cj-blocks",
    providerId: "cjdropshipping",
    title: "Kids' Building Block Set",
    description:
      "Example product — 120-piece building block set for creative play.",
    category: "Family",
    exampleCostCents: 1000,
    examplePriceCents: 1250,
    emoji: "🧱",
    isExample: true,
  },
  {
    id: "example-cj-mouse",
    providerId: "cjdropshipping",
    title: "Ergonomic Wireless Mouse",
    description:
      "Example product — ergonomic wireless mouse with silent clicks and long battery life.",
    category: "Computers",
    exampleCostCents: 800,
    examplePriceCents: 1000,
    emoji: "🖱️",
    isExample: true,
  },
  {
    id: "example-aliexpress-lenskit",
    providerId: "aliexpress",
    title: "Phone Camera Lens Kit",
    description:
      "Example product — clip-on phone camera lens kit with wide, macro, and fisheye lenses.",
    category: "Electronics",
    exampleCostCents: 700,
    examplePriceCents: 900,
    emoji: "📷",
    isExample: true,
  },
  {
    id: "example-aliexpress-knives",
    providerId: "aliexpress",
    title: "Kitchen Knife Set, 6-Piece",
    description:
      "Example product — stainless steel kitchen knife set with wooden block.",
    category: "Home Goods",
    exampleCostCents: 1300,
    examplePriceCents: 1600,
    emoji: "🔪",
    isExample: true,
  },
  {
    id: "example-aliexpress-sunglasses",
    providerId: "aliexpress",
    title: "Polarized Sunglasses",
    description:
      "Example product — polarized UV400 sunglasses with a hard case.",
    category: "Fashion",
    exampleCostCents: 400,
    examplePriceCents: 500,
    emoji: "🕶️",
    isExample: true,
  },
  {
    id: "example-aliexpress-chewtoys",
    providerId: "aliexpress",
    title: "Dog Chew Toy Bundle",
    description:
      "Example product — bundle of durable chew toys for small and medium dogs.",
    category: "Pets",
    exampleCostCents: 500,
    examplePriceCents: 650,
    emoji: "🦴",
    isExample: true,
  },
  {
    id: "example-aliexpress-keyboard",
    providerId: "aliexpress",
    title: "Mechanical Keyboard",
    description:
      "Example product — RGB mechanical keyboard with hot-swappable switches.",
    category: "Computers",
    exampleCostCents: 2200,
    examplePriceCents: 2800,
    emoji: "⌨️",
    isExample: true,
  },
  {
    id: "example-aliexpress-lantern",
    providerId: "aliexpress",
    title: "Camping Lantern",
    description:
      "Example product — rechargeable LED camping lantern with 4 light modes.",
    category: "Sports & Outdoors",
    exampleCostCents: 600,
    examplePriceCents: 750,
    emoji: "🏕️",
    isExample: true,
  },
  {
    id: "example-aliexpress-bikeholder",
    providerId: "aliexpress",
    title: "E-Bike Phone Holder",
    description:
      "Example product — waterproof handlebar phone holder for e-bikes and scooters.",
    category: "E-Bikes",
    exampleCostCents: 350,
    examplePriceCents: 450,
    emoji: "📱",
    isExample: true,
  },
  {
    id: "example-aliexpress-organizer",
    providerId: "aliexpress",
    title: "Desk Organizer Set",
    description:
      "Example product — bamboo desk organizer set with pen holder and trays.",
    category: "Office",
    exampleCostCents: 550,
    examplePriceCents: 700,
    emoji: "🗂️",
    isExample: true,
  },
  {
    id: "example-zendrop-humidifier",
    providerId: "zendrop",
    title: "Aromatherapy Humidifier",
    description:
      "Example product — cool-mist aromatherapy humidifier, shipped fast from a US supplier.",
    category: "Home Goods",
    exampleCostCents: 1200,
    examplePriceCents: 1500,
    emoji: "🌫️",
    isExample: true,
  },
  {
    id: "example-zendrop-hoodie",
    providerId: "zendrop",
    title: "Unisex Hoodie",
    description:
      "Example product — soft unisex fleece hoodie in assorted colors, shipped fast from a US supplier.",
    category: "Fashion",
    exampleCostCents: 1400,
    examplePriceCents: 1800,
    emoji: "🧥",
    isExample: true,
  },
  {
    id: "example-zendrop-scratchpost",
    providerId: "zendrop",
    title: "Cat Scratching Post",
    description:
      "Example product — tall sisal cat scratching post with a perch, shipped fast from a US supplier.",
    category: "Pets",
    exampleCostCents: 1500,
    examplePriceCents: 1900,
    emoji: "🐱",
    isExample: true,
  },
  {
    id: "example-zendrop-deskmat",
    providerId: "zendrop",
    title: "Standing Desk Mat",
    description:
      "Example product — anti-fatigue standing desk mat, shipped fast from a US supplier.",
    category: "Office",
    exampleCostCents: 900,
    examplePriceCents: 1150,
    emoji: "🟫",
    isExample: true,
  },
  {
    id: "example-zendrop-lunchbag",
    providerId: "zendrop",
    title: "Insulated Lunch Bag",
    description:
      "Example product — insulated lunch bag for school or work, shipped fast from a US supplier.",
    category: "Family",
    exampleCostCents: 600,
    examplePriceCents: 750,
    emoji: "🍱",
    isExample: true,
  },
  {
    id: "example-zendrop-motogloves",
    providerId: "zendrop",
    title: "Motorcycle Gloves",
    description:
      "Example product — touchscreen motorcycle gloves with knuckle protection, shipped fast from a US supplier.",
    category: "Motorcycles",
    exampleCostCents: 1100,
    examplePriceCents: 1400,
    emoji: "🧤",
    isExample: true,
  },
  {
    id: "example-zendrop-daypack",
    providerId: "zendrop",
    title: "Hiking Daypack, 20L",
    description:
      "Example product — lightweight 20L hiking daypack with hydration pocket, shipped fast from a US supplier.",
    category: "Sports & Outdoors",
    exampleCostCents: 1600,
    examplePriceCents: 2000,
    emoji: "🎒",
    isExample: true,
  },
  {
    id: "example-zendrop-charger",
    providerId: "zendrop",
    title: "Wireless Charging Pad",
    description:
      "Example product — fast wireless charging pad for phones and earbuds, shipped fast from a US supplier.",
    category: "Electronics",
    exampleCostCents: 800,
    examplePriceCents: 1000,
    emoji: "🔌",
    isExample: true,
  },
  {
    id: "example-spocket-candles",
    providerId: "spocket",
    title: "Scented Candle Trio",
    description:
      "Example product — trio of hand-poured scented candles from a vetted US supplier.",
    category: "Home Goods",
    exampleCostCents: 800,
    examplePriceCents: 1000,
    emoji: "🕯️",
    isExample: true,
  },
  {
    id: "example-spocket-shoes",
    providerId: "spocket",
    title: "Running Shoes",
    description:
      "Example product — lightweight running shoes with cushioned soles from a vetted US supplier.",
    category: "Fashion",
    exampleCostCents: 2400,
    examplePriceCents: 3000,
    emoji: "👟",
    isExample: true,
  },
  {
    id: "example-spocket-dogbed",
    providerId: "spocket",
    title: "Orthopedic Dog Bed",
    description:
      "Example product — orthopedic dog bed with washable cover from a vetted US supplier.",
    category: "Pets",
    exampleCostCents: 1800,
    examplePriceCents: 2300,
    emoji: "🐕",
    isExample: true,
  },
  {
    id: "example-spocket-webcam",
    providerId: "spocket",
    title: "1080p Webcam",
    description:
      "Example product — 1080p webcam with built-in mic from a vetted EU supplier.",
    category: "Computers",
    exampleCostCents: 1700,
    examplePriceCents: 2100,
    emoji: "📹",
    isExample: true,
  },
  {
    id: "example-spocket-atvbag",
    providerId: "spocket",
    title: "ATV Storage Bag",
    description:
      "Example product — waterproof rear storage bag for ATVs and four wheelers from a vetted US supplier.",
    category: "ATVs & Four Wheelers",
    exampleCostCents: 1300,
    examplePriceCents: 1600,
    emoji: "🛻",
    isExample: true,
  },
  {
    id: "example-spocket-tracker",
    providerId: "spocket",
    title: "Fitness Tracker Band",
    description:
      "Example product — fitness tracker band with heart-rate monitor from a vetted US supplier.",
    category: "Electronics",
    exampleCostCents: 1300,
    examplePriceCents: 1650,
    emoji: "⌚",
    isExample: true,
  },
  {
    id: "example-spocket-notebook",
    providerId: "spocket",
    title: "Notebook & Pen Gift Set",
    description:
      "Example product — leather notebook and pen gift set from a vetted EU supplier.",
    category: "Office",
    exampleCostCents: 450,
    examplePriceCents: 550,
    emoji: "📓",
    isExample: true,
  },
  {
    id: "example-spocket-stroller",
    providerId: "spocket",
    title: "Baby Stroller Organizer",
    description:
      "Example product — stroller organizer with cup holders and zip pockets from a vetted US supplier.",
    category: "Family",
    exampleCostCents: 700,
    examplePriceCents: 900,
    emoji: "🍼",
    isExample: true,
  },
];
