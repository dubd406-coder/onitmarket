"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getBrowserSupabase } from "@/lib/supabase-client";
import { formatPrice } from "@/lib/demo-data";
import type { Listing } from "@/lib/types";

/** Place a bid on a live auction (signed-in users only). */
export default function BidForm({
  listing,
  minBidCents,
}: {
  listing: Listing;
  minBidCents: number;
}) {
  const router = useRouter();
  const [amount, setAmount] = useState((minBidCents / 100).toFixed(2));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const supabase = getBrowserSupabase();
    if (!supabase) {
      setError("Supabase isn't connected yet — see SETUP.md to connect it.");
      return;
    }
    const cents = Math.round(parseFloat(amount) * 100);
    if (!Number.isFinite(cents) || cents < minBidCents) {
      setError(`Your bid must be at least ${formatPrice(minBidCents)}.`);
      return;
    }
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      router.push("/auth/sign-in");
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("bids").insert({
      listing_id: listing.id,
      bidder_id: userData.user.id,
      amount_cents: cents,
    });
    setSaving(false);
    if (error) {
      setError(error.message);
      return;
    }
    setDone(true);
    router.refresh();
  }

  if (done) {
    return (
      <p className="form-ok">
        Bid placed — you&apos;re the top bidder for now. Check back before
        the auction ends.
      </p>
    );
  }

  return (
    <form className="form" onSubmit={onSubmit}>
      <label>
        Your bid (USD) — minimum {formatPrice(minBidCents)}
        <input
          type="number"
          min={minBidCents / 100}
          step="0.01"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          required
        />
      </label>
      <p className="muted" style={{ fontSize: 13, margin: 0 }}>
        Bids are final. The highest bid when the clock runs out wins.
      </p>
      {error && <p className="form-error">{error}</p>}
      <button className="btn" type="submit" disabled={saving}>
        {saving ? "Placing bid…" : "Place bid"}
      </button>
    </form>
  );
}
