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
 * description, and photos and checks comparable sales) needs an LLM
 * provider: set an OpenAI or Anthropic API key in env and replace
 * estimateValue() with a call to that provider, keeping this guide
 * as the fallback when the provider is unavailable.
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
  electronics: { lowCents: 2500, highCents: 60000 },
  "home-goods": { lowCents: 1000, highCents: 40000 },
  vehicles: { lowCents: 100000, highCents: 2500000 },
  fashion: { lowCents: 500, highCents: 30000 },
  family: { lowCents: 500, highCents: 20000 },
  office: { lowCents: 1000, highCents: 50000 },
  pets: { lowCents: 500, highCents: 20000 },
  services: { lowCents: 2000, highCents: 50000 },
  "homes-for-sale": { lowCents: 5000000, highCents: 100000000 },
  "homes-for-rent": { lowCents: 50000, highCents: 300000 },
  rvs: { lowCents: 500000, highCents: 8000000 },
  boats: { lowCents: 200000, highCents: 6000000 },
  motorcycles: { lowCents: 150000, highCents: 1500000 },
  atvs: { lowCents: 100000, highCents: 1200000 },
  "e-bikes": { lowCents: 30000, highCents: 300000 },
  sports: { lowCents: 1000, highCents: 80000 },
  computers: { lowCents: 5000, highCents: 150000 },
  art: { lowCents: 2000, highCents: 500000 },
  "coins-collectibles": { lowCents: 500, highCents: 200000 },
  "trading-cards": { lowCents: 100, highCents: 100000 },
  "sports-memorabilia": { lowCents: 1000, highCents: 300000 },
  "comics-books": { lowCents: 100, highCents: 50000 },
  "antiques-vintage": { lowCents: 1000, highCents: 250000 },
};

const DEFAULT_BAND = { lowCents: 1000, highCents: 30000 };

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
  /** What moves this item's value up or down within (or beyond) the range. */
  factors: string[];
}

function roundToDollar(cents: number): number {
  return Math.max(100, Math.round(cents / 100) * 100);
}

export function estimateValue(
  categorySlug: string,
  condition: Condition
): Estimate {
  const band = CATEGORY_BANDS[categorySlug] ?? DEFAULT_BAND;
  const multiplier = CONDITION_MULTIPLIERS[condition] ?? 0.7;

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

  return { lowCents, highCents, midpointCents, factors };
}

/**
 * Flat fee for a detailed appraisal, in cents. Default: 500 ($5).
 * Read server-side by POST /api/appraisals/[id]/pay — the instant
 * estimate is always free. Set APPRAISAL_PRICE_CENTS in env to
 * change it (see .env.local.example); there is no other price in
 * the code. (This module is also bundled for the browser, where
 * the env var is unset and the default applies — the form only
 * ever shows the "$5" UI text, never this value.)
 */
export function getAppraisalPriceCents(): number {
  const raw = Number(process.env.APPRAISAL_PRICE_CENTS);
  if (Number.isFinite(raw) && raw > 0) return Math.round(raw);
  return 500;
}
