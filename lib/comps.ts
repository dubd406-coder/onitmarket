/**
 * User-provided sold comps (lib/comps.ts) — client-safe, pure math.
 *
 * The honest accuracy unlock for appraisals without a paid data
 * source: the user finds actual SOLD prices for the same item and
 * pastes them in; we do transparent math (median + interquartile
 * range) and label it unverified. We never invent comps, and
 * confidence never reaches "high" on unverified user data.
 */

export interface CompSummary {
  count: number;
  medianCents: number;
  lowCents: number;
  highCents: number;
  confidence: "low" | "medium";
  /** Prices flagged as >3x or <1/3 the median — shown, not hidden. */
  outliersCents: number[];
}

function median(sorted: number[]): number {
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

/** Parse "120, 95.50 $140" style input into cents (max 8 prices). */
export function parseCompPrices(input: string): number[] {
  return input
    .split(/[\s,;]+/)
    .map((part) => Number(part.replace(/^\$/, "")))
    .filter((n) => Number.isFinite(n) && n > 0 && n <= 10_000_000)
    .slice(0, 8)
    .map((n) => Math.round(n * 100));
}

export function summarizeComps(pricesCents: number[]): CompSummary | null {
  const clean = pricesCents.filter((c) => c > 0).sort((a, b) => a - b);
  if (clean.length === 0) return null;
  const med = median(clean);
  const outliers = clean.filter((c) => c > med * 3 || c * 3 < med);
  const kept = clean.filter((c) => !(c > med * 3 || c * 3 < med));
  const use = kept.length > 0 ? kept : clean;
  let low: number;
  let high: number;
  if (use.length >= 4) {
    // Interquartile range — where the middle half actually sold.
    low = use[Math.floor(use.length * 0.25)];
    high = use[Math.min(use.length - 1, Math.ceil(use.length * 0.75) - 1)];
  } else {
    low = use[0];
    high = use[use.length - 1];
  }
  return {
    count: clean.length,
    medianCents: med,
    lowCents: low,
    highCents: high,
    confidence: clean.length >= 4 ? "medium" : "low",
    outliersCents: outliers,
  };
}

/** Outbound sold-comp searches, built from what the user typed. */
export function compSearchLinks(query: string): { label: string; url: string }[] {
  const q = encodeURIComponent(query.trim());
  if (!q) return [];
  return [
    {
      label: "eBay sold listings",
      url: `https://www.ebay.com/sch/i.html?_nkw=${q}&LH_Sold=1&LH_Complete=1`,
    },
    {
      label: "Facebook Marketplace",
      url: `https://www.facebook.com/marketplace/search/?query=${q}`,
    },
    { label: "Mercari", url: `https://www.mercari.com/search/?keyword=${q}` },
    {
      label: "Google",
      url: `https://www.google.com/search?q=${q}+sold+price`,
    },
  ];
}
