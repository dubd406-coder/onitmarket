import { NextResponse } from "next/server";
import {
  getCurrentUser,
  getServerSupabase,
  isSupabaseConfigured,
} from "@/lib/supabase-server";
import {
  estimateValue,
  getAppraisalPriceCents,
  type Condition,
} from "@/lib/appraisal";

/**
 * POST /api/appraisals — save a request for a detailed appraisal.
 *
 * Signed-in users only. The instant estimate shown on /appraise is
 * computed in the browser from lib/appraisal.ts; this route stores
 * the request (with the estimate range) so it can be reviewed and
 * answered. The server recomputes the estimate so a tampered range
 * can't be saved.
 */
export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase isn't connected yet." },
      { status: 503 }
    );
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sign in to request a detailed appraisal." },
      { status: 401 }
    );
  }

  let body: {
    title?: unknown;
    category?: unknown;
    condition?: unknown;
    description?: unknown;
    askingPriceCents?: unknown;
    listingId?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const title = String(body.title ?? "").trim();
  const category = String(body.category ?? "").trim();
  const condition = String(body.condition ?? "").trim() as Condition;
  const description = String(body.description ?? "").trim();
  const askingPriceCents =
    body.askingPriceCents === null || body.askingPriceCents === undefined
      ? null
      : Math.round(Number(body.askingPriceCents));
  const listingId = body.listingId ? String(body.listingId) : null;

  if (!title || !category || !condition) {
    return NextResponse.json(
      { error: "Title, category, and condition are required." },
      { status: 400 }
    );
  }
  if (askingPriceCents !== null && (!Number.isFinite(askingPriceCents) || askingPriceCents < 0)) {
    return NextResponse.json(
      { error: "Asking price must be a positive amount." },
      { status: 400 }
    );
  }

  const estimate = estimateValue(category, condition, `${title} ${description}`);

  // Detailed appraisals are free (price 0) — the request is
  // submitted for review right away, no payment step. If a price
  // is ever set again via APPRAISAL_PRICE_CENTS, paid stays false
  // and the pay endpoint collects it.
  const free = getAppraisalPriceCents() === 0;

  const supabase = await getServerSupabase();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase isn't configured." }, { status: 503 });
  }

  const { data, error } = await supabase
    .from("appraisals")
    .insert({
      user_id: user.id,
      listing_id: listingId,
      title,
      category,
      condition,
      description: description || null,
      asking_price_cents: askingPriceCents,
      estimate_low_cents: estimate.lowCents,
      estimate_high_cents: estimate.highCents,
      status: "pending",
      paid: free,
    })
    .select("id")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, id: data?.id ?? null, paid: free });
}
