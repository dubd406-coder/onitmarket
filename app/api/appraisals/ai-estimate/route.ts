import { NextResponse } from "next/server";
import { aiAvailable, chatCompletion } from "@/lib/ai";

/**
 * POST /api/appraisals/ai-estimate — an AI appraisal for one item.
 *
 * Public: no sign-in required, because it powers the free estimate
 * on /appraise. The instant guide (lib/appraisal.ts) is still shown
 * first; this route sharpens it with the model's market knowledge.
 *
 * - No API key configured → { available: false } (not an error).
 * - Any failure (bad JSON, bad numbers, provider error) →
 *   { available: false, fallback: true } so the caller falls back
 *   to the guide.
 * - Success → { available: true, lowCents, highCents, confidence,
 *   reasoning, checks }.
 */

const SYSTEM = `You appraise items for a peer-to-peer marketplace. Given an item's title, category, condition, and description, estimate its typical US resale value (what a buyer would actually pay) as a price range in USD cents. Use your knowledge of real market prices for that kind of item. Be honest about uncertainty: wide ranges and low confidence for rare, collectible, or poorly described items. Reply with a JSON object only, no other text:
{
  "lowCents": <number>,
  "highCents": <number>,
  "confidence": "low" | "medium" | "high",
  "reasoning": "<1-3 sentences: why this range, in plain language>",
  "checks": ["<things that would change the value, e.g. authenticity, completeness, exact model/year>"]
}`;

export async function POST(request: Request) {
  let body: {
    title?: unknown;
    category?: unknown;
    condition?: unknown;
    description?: unknown;
    imageUrl?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const title = String(body.title ?? "").trim();
  const category = String(body.category ?? "").trim();
  const condition = String(body.condition ?? "").trim();
  const description = String(body.description ?? "").trim();
  const imageUrl =
    typeof body.imageUrl === "string" && body.imageUrl.trim()
      ? body.imageUrl.trim()
      : undefined;

  if (!title || !category || !condition) {
    return NextResponse.json(
      { error: "Title, category, and condition are required." },
      { status: 400 }
    );
  }

  if (!aiAvailable()) {
    return NextResponse.json({ available: false });
  }

  const user = [
    `Title: ${title}`,
    `Category: ${category}`,
    `Condition: ${condition}`,
    description ? `Description: ${description}` : null,
    imageUrl
      ? "A photo of the item is attached — use it to identify the exact item, brand, and condition."
      : null,
  ]
    .filter(Boolean)
    .join("\n");

  let text: string;
  try {
    text = await chatCompletion({ system: SYSTEM, user, json: true, imageUrl });
  } catch {
    return NextResponse.json({ available: false, fallback: true });
  }

  try {
    const parsed = JSON.parse(text);
    let lowCents = Math.round(Number(parsed.lowCents));
    let highCents = Math.round(Number(parsed.highCents));
    if (
      !Number.isFinite(lowCents) ||
      !Number.isFinite(highCents) ||
      lowCents <= 0 ||
      highCents <= 0
    ) {
      return NextResponse.json({ available: false, fallback: true });
    }
    if (lowCents > highCents) {
      const swap = lowCents;
      lowCents = highCents;
      highCents = swap;
    }
    const confidence =
      parsed.confidence === "high" ||
      parsed.confidence === "medium" ||
      parsed.confidence === "low"
        ? parsed.confidence
        : "low";
    const reasoning =
      typeof parsed.reasoning === "string" && parsed.reasoning.trim()
        ? parsed.reasoning.trim()
        : "";
    const checks = Array.isArray(parsed.checks)
      ? parsed.checks
          .filter(
            (c: unknown): c is string =>
              typeof c === "string" && c.trim() !== ""
          )
          .slice(0, 6)
      : [];
    return NextResponse.json({
      available: true,
      lowCents,
      highCents,
      confidence,
      reasoning,
      checks,
    });
  } catch {
    return NextResponse.json({ available: false, fallback: true });
  }
}
