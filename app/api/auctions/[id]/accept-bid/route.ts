import { NextResponse } from "next/server";
import { getCurrentUser, isSupabaseConfigured } from "@/lib/supabase-server";
import { acceptBidEarly } from "@/lib/auction-server";

export const dynamic = "force-dynamic";

/**
 * POST /api/auctions/[id]/accept-bid — the seller accepts a bid
 * before the clock runs out, ending the auction immediately.
 * Body: { bid_id }. Owner only; the accepted bid becomes the
 * winner and moves into the normal Pay-now / arrange flow.
 * Accepting below an active reserve is allowed (the UI warns the
 * seller first); the response flags belowReserve.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase isn't connected yet." },
      { status: 503 }
    );
  }
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sign in to accept a bid." },
      { status: 401 }
    );
  }
  const { id } = await params;
  let bidId: string;
  try {
    const body = await request.json();
    bidId = String(body.bid_id ?? "");
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  if (!bidId) {
    return NextResponse.json({ error: "Missing bid_id." }, { status: 400 });
  }

  const result = await acceptBidEarly(id, bidId, user.id);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }
  return NextResponse.json({
    ok: true,
    listing: result.listing,
    below_reserve: result.belowReserve,
  });
}
