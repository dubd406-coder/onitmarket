/**
 * ONIT appraisal guide (lib/appraisal.ts).
 *
 * A transparent, instant estimate — NOT a real AI appraisal of a
 * specific item. It takes the typical used-item price range for the
 * item's category and adjusts it by condition, so a buyer or seller
 * gets a sensible ballpark before listing or buying. The UI always
 * labels it an estimate and a guide only, never a guarantee.
 *
 * A real item-specific appraisal (one that reads the title,
 * description, and photos and checks comparable sales) lives in
 * lib/ai.ts (POST /api/appraisals/ai-estimate) — it sharpens this
 * guide with the model's market knowledge. This guide stays as the
 * fallback when no AI key is set.
 */

export type Condition = "new" | "like-new" | "good" | "fair" | "for-parts";

export const CONDITIONS: { value: Condition; label: string }[] = [
  { value: "new", label: "New" },
  { value: "like-new", label: "Like new" },
  { value: "good", label: "Good" },
  { value: "fair", label: "Fair" },
  { value: "for-parts", label: "For parts" },
];

/** How much of the category range a condition keeps. */
export const CONDITION_MULTIPLIERS: Record<Condition, number> = {
  new: 1.0,
  "like-new": 0.85,
  good: 0.7,
  fair: 0.5,
  "for-parts": 0.25,
};

/**
 * Typical used-item price range per category, in cents. These are
 * broad market bands, not prices for any one item — the range is
 * wide on purpose for collectibles, where rarity and authenticity
 * move value far more than the category average.
 */
export const CATEGORY_BANDS: Record<string, { lowCents: number; highCents: number }> = {
  electronics: { lowCents: 1500, highCents: 35000 },
  "home-goods": { lowCents: 500, highCents: 20000 },
  vehicles: { lowCents: 100000, highCents: 2500000 },
  fashion: { lowCents: 300, highCents: 12000 },
  family: { lowCents: 300, highCents: 10000 },
  office: { lowCents: 500, highCents: 25000 },
  pets: { lowCents: 300, highCents: 10000 },
  services: { lowCents: 2000, highCents: 50000 },
  "homes-for-sale": { lowCents: 5000000, highCents: 100000000 },
  "homes-for-rent": { lowCents: 50000, highCents: 300000 },
  rvs: { lowCents: 500000, highCents: 8000000 },
  boats: { lowCents: 200000, highCents: 6000000 },
  motorcycles: { lowCents: 150000, highCents: 1500000 },
  atvs: { lowCents: 100000, highCents: 1200000 },
  "e-bikes": { lowCents: 30000, highCents: 300000 },
  sports: { lowCents: 500, highCents: 30000 },
  computers: { lowCents: 3000, highCents: 80000 },
  art: { lowCents: 1000, highCents: 80000 },
  "coins-collectibles": { lowCents: 100, highCents: 50000 },
  "trading-cards": { lowCents: 100, highCents: 25000 },
  "sports-memorabilia": { lowCents: 500, highCents: 60000 },
  "comics-books": { lowCents: 100, highCents: 15000 },
  "antiques-vintage": { lowCents: 500, highCents: 60000 },
};

const DEFAULT_BAND = { lowCents: 500, highCents: 15000 };

const COLLECTIBLE_SLUGS = new Set([
  "art",
  "coins-collectibles",
  "trading-cards",
  "sports-memorabilia",
  "comics-books",
  "antiques-vintage",
]);

const BIG_TICKET_SLUGS = new Set([
  "vehicles",
  "homes-for-sale",
  "homes-for-rent",
  "rvs",
  "boats",
  "motorcycles",
  "atvs",
]);

export interface Estimate {
  lowCents: number;
  highCents: number;
  midpointCents: number;
  /** Guide-only confidence is always low — it is a category band,
      not a price for the exact item. User sold comps can raise it. */
  confidence: "low";
  basis: string;
  /** What moves this item's value up or down within (or beyond) the range. */
  factors: string[];
}

/** Guide prices are rounded to sensible increments — no fake cents
    precision on a broad category band. */
export function formatGuidePrice(cents: number): string {
  const dollars = cents / 100;
  const step = dollars < 50 ? 1 : dollars < 500 ? 5 : dollars < 5000 ? 25 : 100;
  if (cents <= 0) return "$0";
  const rounded = Math.max(step, Math.round(dollars / step) * step);
  return `$${rounded.toLocaleString("en-US")}`;
}

function roundToDollar(cents: number): number {
  return Math.max(100, Math.round(cents / 100) * 100);
}

const DISPOSABLE_RE =
  /\b(paper bag|grocery bag|shopping bag|plastic bag|cardboard box|shipping box|paper plate|paper cup|napkins?|drinking straws?|bottle caps?|empty cans?|empty bottles?|newspapers?|junk mail|egg cartons?|toilet paper roll|paper towels?)\b/i;
const VALUE_SIGNAL_RE =
  /\b(vintage|antique|collectible|rare|signed|autographed|designer|luxury|limited edition|first edition|sterling|solid gold|14k|18k|24k)\b/i;

export function estimateValue(
  categorySlug: string,
  condition: Condition,
  itemText = ""
): Estimate {
  const band = CATEGORY_BANDS[categorySlug] ?? DEFAULT_BAND;
  const multiplier = CONDITION_MULTIPLIERS[condition] ?? 0.7;

  // Sanity cap: an ordinary disposable (a brown paper bag, a
  // cardboard box) is worth about nothing used, whatever category
  // was picked — never a three-figure category midpoint. A stated
  // vintage/collectible/designer signal removes the cap.
  if (DISPOSABLE_RE.test(itemText) && !VALUE_SIGNAL_RE.test(itemText)) {
    const highCents = condition === "new" ? 200 : 100;
    return {
      lowCents: 0,
      highCents,
      midpointCents: Math.round(highCents / 2),
      confidence: "low",
      basis:
        "That's an everyday disposable item — used, it's worth about nothing on its own. If it's actually vintage, collectible, or a designer piece, say so in the description and check sold prices for that exact item.",
      factors: [
        "Ordinary bags, boxes, and disposables have no resale value by themselves.",
        "Only rarity, age, a collectible brand, or a signature changes that — and then sold prices for the exact item are the proof.",
      ],
    };
  }

  const lowCents = roundToDollar(band.lowCents * multiplier);
  const highCents = roundToDollar(band.highCents * multiplier);
  const midpointCents = Math.round((lowCents + highCents) / 2);

  const factors: string[] = [
    "Condition is the biggest lever — an honest description and clear photos help buyers trust the price.",
    "Brand and model matter more than the category average.",
    "Completeness raises value: original box, accessories, and paperwork.",
  ];
  if (COLLECTIBLE_SLUGS.has(categorySlug)) {
    factors.push(
      "Rarity and provenance — limited runs, signatures, and certificates of authenticity raise value.",
      "For collectibles, small flaws can mean big price differences, so condition is everything.",
      "Authenticity — verified genuine items are worth far more than copies or reprints."
    );
  }
  if (BIG_TICKET_SLUGS.has(categorySlug)) {
    factors.push(
      "Year, mileage, and service history move the price most.",
      "Get a second opinion before buying or selling at the top of the range."
    );
  }
  factors.push(
    "Demand — popular items sell near the top of the range; unusual items take longer to find the right buyer."
  );

  return {
    lowCents,
    highCents,
    midpointCents,
    confidence: "low",
    basis:
      "Typical prices for this category and condition — not a price for your exact item yet. Brand, model, and sold prices for the same item narrow it down.",
    factors,
  };
}

/**
 * Flat fee for a detailed appraisal, in cents. Default: 0 (free).
 * Detailed appraisals are free — ONIT makes its money when the item
 * sells (the platform fee on the sale). Set APPRAISAL_PRICE_CENTS in
 * env to charge again (see .env.local.example); there is no other
 * price in the code. (This module is also bundled for the browser,
 * where the env var is unset and the default applies.)
 */
export function getAppraisalPriceCents(): number {
  const raw = Number(process.env.APPRAISAL_PRICE_CENTS);
  if (Number.isFinite(raw) && raw >= 0) return Math.round(raw);
  return 0;
}
