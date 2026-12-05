import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/supabase-server";
import { aiAvailable, chatCompletion } from "@/lib/ai";

/**
 * POST /api/listings/ai-description — draft a listing description.
 *
 * Signed-in users only (it writes into a seller's listing). The
 * model writes only from what the seller provided — it must never
 * invent specifics (brand, model, flaws, what's included) that the
 * seller didn't give. No key → { available: false } (not an error).
 */

const SYSTEM = `You write marketplace listing descriptions for a peer-to-peer marketplace. Write a clear, honest description from the details the seller gave: 2–4 short paragraphs or bullet points covering what the item is, its condition, what's included, and any flaws. Never invent specifics the seller didn't provide — no brand, model, year, or condition detail that wasn't given. If a detail is missing, say what a buyer would want to know instead of guessing. Plain language, no hype, no emojis.`;

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sign in to use the AI description helper." },
      { status: 401 }
    );
  }

  let body: {
    title?: unknown;
    category?: unknown;
    condition?: unknown;
    keywords?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const title = String(body.title ?? "").trim();
  const category = String(body.category ?? "").trim();
  const condition = String(body.condition ?? "").trim();
  const keywords = String(body.keywords ?? "").trim();

  if (!title) {
    return NextResponse.json(
      { error: "A title is required." },
      { status: 400 }
    );
  }

  if (!aiAvailable()) {
    return NextResponse.json({ available: false });
  }

  const userPrompt = [
    `Title: ${title}`,
    category ? `Category: ${category}` : null,
    condition ? `Condition: ${condition}` : null,
    keywords ? `Seller's notes: ${keywords}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  let description: string;
  try {
    description = await chatCompletion({ system: SYSTEM, user: userPrompt });
  } catch {
    return NextResponse.json({ available: false, fallback: true });
  }

  return NextResponse.json({ available: true, description });
}
