"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getBrowserSupabase } from "@/lib/supabase-client";
import type { Listing, OfferType } from "@/lib/types";

/** Make an offer on a listing (cash, trade, or work). */
export default function OfferForm({ listing }: { listing: Listing }) {
  const router = useRouter();
  const [amount, setAmount] = useState("");
  const [offerType, setOfferType] = useState<OfferType>("cash");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const isCash = offerType === "cash" && listing.listing_type !== "trade" && listing.listing_type !== "work";

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const supabase = getBrowserSupabase();
    if (!supabase) {
      setError("Supabase isn't connected yet — see SETUP.md to connect it.");
      return;
    }
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      router.push("/auth/sign-in");
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("offers").insert({
      listing_id: listing.id,
      buyer_id: userData.user.id,
      amount_cents: isCash && amount ? Math.round(parseFloat(amount) * 100) : null,
      message: message.trim() || null,
      offer_type: offerType,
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
    return <p className="form-ok">Offer sent — the seller can accept or decline it from their offers page.</p>;
  }

  return (
    <form className="form" onSubmit={onSubmit}>
      <label>
        Offer type
        <select value={offerType} onChange={(e) => setOfferType(e.target.value as OfferType)}>
          <option value="cash">Cash offer</option>
          <option value="trade">Trade — offer an item</option>
          <option value="work">Work — offer a service</option>
        </select>
      </label>
      {isCash && (
        <label>
          Your offer (USD)
          <input
            type="number"
            min="0"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder={listing.price_cents ? String(listing.price_cents / 100) : "0.00"}
            required
          />
        </label>
      )}
      <label>
        Message to the seller
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Tell the seller about your offer…"
        />
      </label>
      {error && <p className="form-error">{error}</p>}
      <button className="btn" type="submit" disabled={saving}>
        {saving ? "Sending…" : "Send offer"}
      </button>
    </form>
  );
}
