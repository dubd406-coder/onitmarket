import { NextResponse } from "next/server";
import { aiAvailable, chatCompletion } from "@/lib/ai";
import { CATEGORY_BANDS, CONDITIONS, estimateValue, type Condition } from "@/lib/appraisal";

/**
 * POST /api/appraisals/ai-estimate — an AI appraisal for one item.
 *
 * Public (powers the free estimate on /appraise), so it is hardened
 * BEFORE any key exists: input caps, category/condition allowlists,
 * no arbitrary image URLs, per-IP rate limit, output sanity checks.
 * The key is Derrick's money — abuse here spends it.
 *
 * - No API key → { available: false, reason: "no-key" }
 * - Rate limited → { available: false, reason: "rate-limited" }
 * - Provider/parse failure → { available: false, reason: "provider-error", fallback: true }
 * - Success → { available: true, lowCents, highCents, confidence, reasoning, checks }
 */

const SYSTEM = `You appraise items for a peer-to-peer marketplace. Estimate the typical US SOLD price (what buyers actually paid, not asking prices) as a range in USD cents. Rules:
- Never invent comparable sales, model numbers, features, or provenance that were not in the input. If you cannot identify the exact item, say so in reasoning, use a wide range, and set confidence "low".
- Wide ranges and low confidence for rare, collectible, or poorly described items. A narrow range needs a specific, common, well-described item.
- Sold prices you were given by the user are unverified; weigh them but do not treat them as confirmed.
Reply with a JSON object only, no other text:
{
  "lowCents": <number>,
  "highCents": <number>,
  "confidence": "low" | "medium" | "high",
  "reasoning": "<1-3 sentences, plain language, no invented sales>",
  "checks": ["<things that would change the value>"]
}`;

// Best-effort per-IP limit. In-memory counters reset per serverless
// instance, so this blunts casual abuse, not a determined attacker;
// the hard circuit-breaker is the spend cap on the OpenAI account.
const RATE_LIMIT_PER_HOUR = 10;
const hits = new Map<string, number[]>();

function rateLimited(request: Request): boolean {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 3_600_000);
  if (recent.length >= RATE_LIMIT_PER_HOUR) return true;
  recent.push(now);
  hits.set(ip, recent);
  return false;
}

function roundGuide(cents: number): number {
  const dollars = cents / 100;
  const step = dollars < 50 ? 1 : dollars < 500 ? 5 : dollars < 5000 ? 25 : 100;
  return Math.max(step * 100, Math.round(dollars / step) * step * 100);
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const title = String(body.title ?? "").trim().slice(0, 120);
  const category = String(body.category ?? "").trim();
  const condition = String(body.condition ?? "").trim();
  const description = String(body.description ?? "").trim().slice(0, 2000);
  const brand = String(body.brand ?? "").trim().slice(0, 60);
  const model = String(body.model ?? "").trim().slice(0, 60);
  const year = String(body.year ?? "").trim().slice(0, 20);
  const comps = Array.isArray(body.compPricesCents)
    ? body.compPricesCents
        .map((c) => Math.round(Number(c)))
        .filter((c) => Number.isFinite(c) && c > 0 && c <= 1_000_000_000)
        .slice(0, 8)
    : [];

  if (!title || !(category in CATEGORY_BANDS)) {
    return NextResponse.json(
      { error: "Title and a valid category are required." },
      { status: 400 }
    );
  }
  if (!CONDITIONS.some((c) => c.value === condition)) {
    return NextResponse.json({ error: "Valid condition required." }, { status: 400 });
  }

  if (!aiAvailable()) {
    return NextResponse.json({ available: false, reason: "no-key" });
  }
  if (rateLimited(request)) {
    return NextResponse.json({ available: false, reason: "rate-limited" });
  }

  const user = [
    `Today: ${new Date().toISOString().slice(0, 10)}`,
    `Title: ${title}`,
    brand ? `Brand: ${brand}` : null,
    model ? `Model: ${model}` : null,
    year ? `Year: ${year}` : null,
    `Category: ${category}`,
    `Condition: ${condition}`,
    description ? `Description: ${description}` : null,
    comps.length
      ? `User-found sold prices (unverified), USD: ${comps.map((c) => `$${(c / 100).toFixed(2)}`).join(", ")}`
      : null,
  ]
    .filter(Boolean)
    .join("\n");

  let text: string;
  try {
    text = await chatCompletion({ system: SYSTEM, user, json: true, maxTokens: 500 });
  } catch (err) {
    console.error(
      "[ai-estimate] provider error:",
      err instanceof Error ? err.message : "unknown"
    );
    return NextResponse.json({
      available: false,
      reason: "provider-error",
      fallback: true,
    });
  }

  try {
    const parsed = JSON.parse(text);
    let lowCents = Math.round(Number(parsed.lowCents));
    let highCents = Math.round(Number(parsed.highCents));
    if (
      !Number.isFinite(lowCents) ||
      !Number.isFinite(highCents) ||
      lowCents <= 0 ||
      highCents <= 0 ||
      highCents > 100_000_000_00
    ) {
      return NextResponse.json({
        available: false,
        reason: "provider-error",
        fallback: true,
      });
    }
    if (lowCents > highCents) [lowCents, highCents] = [highCents, lowCents];
    let confidence =
      parsed.confidence === "high" || parsed.confidence === "medium"
        ? parsed.confidence
        : "low";
    // Minimum range width by confidence — widen, never fake precision.
    const minRatio = confidence === "low" ? 2.5 : confidence === "medium" ? 1.6 : 1.25;
    if (highCents < lowCents * minRatio) {
      highCents = Math.round(lowCents * minRatio);
    }
    // Wildly outside the category guide → trust it less, say so.
    const guide = estimateValue(category, condition as Condition, `${title} ${brand} ${description}`);
    const checks = Array.isArray(parsed.checks)
      ? parsed.checks
          .filter((c: unknown): c is string => typeof c === "string" && c.trim() !== "")
          .map((c: string) => c.trim().slice(0, 200))
          .slice(0, 6)
      : [];
    if (highCents < guide.lowCents / 10 || lowCents > guide.highCents * 10) {
      confidence = "low";
      checks.unshift(
        "This range is far outside typical prices for the category — verify the exact model and recent sold prices before trusting it."
      );
    }
    const reasoning =
      typeof parsed.reasoning === "string"
        ? parsed.reasoning.trim().slice(0, 500)
        : "";
    return NextResponse.json({
      available: true,
      lowCents: roundGuide(lowCents),
      highCents: roundGuide(highCents),
      confidence,
      reasoning,
      checks: checks.slice(0, 6),
    });
  } catch {
    return NextResponse.json({
      available: false,
      reason: "provider-error",
      fallback: true,
    });
  }
}
