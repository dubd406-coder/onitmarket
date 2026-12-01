"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getBrowserSupabase } from "@/lib/supabase-client";
import type { Listing, TradeType } from "@/lib/types";

/** Propose a trade on any listing (signed-in users only). */
export default function TradeForm({ listing }: { listing: Listing }) {
  const router = useRouter();
  const [tradeType, setTradeType] = useState<TradeType>("item-for-item");
  const [offerTitle, setOfferTitle] = useState("");
  const [offerDescription, setOfferDescription] = useState("");
  const [message, setMessage] = useState("");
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
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      router.push("/auth/sign-in");
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("trade_proposals").insert({
      listing_id: listing.id,
      proposer_id: userData.user.id,
      trade_type: tradeType,
      offer_title: offerTitle.trim(),
      offer_description: offerDescription.trim() || null,
      message: message.trim() || null,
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
        Trade proposed — the seller can accept, decline, or counter it from
        their offers page.
      </p>
    );
  }

  return (
    <form className="form" onSubmit={onSubmit}>
      <label>
        What kind of trade?
        <select
          value={tradeType}
          onChange={(e) => setTradeType(e.target.value as TradeType)}
        >
          <option value="item-for-item">Item for Item — swap something you have</option>
          <option value="item-for-work">Item for Work — offer an item for labor</option>
          <option value="work-for-work">Work for Work — exchange services</option>
        </select>
      </label>
      <label>
        What are you offering?
        <input
          value={offerTitle}
          onChange={(e) => setOfferTitle(e.target.value)}
          placeholder="Cordless drill, a day of yard work…"
          required
          maxLength={120}
        />
      </label>
      <label>
        Describe your offer
        <textarea
          value={offerDescription}
          onChange={(e) => setOfferDescription(e.target.value)}
          placeholder="Condition, what's included, when you're available…"
        />
      </label>
      <label>
        Message to the seller
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Tell the seller about your proposal…"
        />
      </label>
      {error && <p className="form-error">{error}</p>}
      <button className="btn" type="submit" disabled={saving}>
        {saving ? "Sending…" : "Propose trade"}
      </button>
    </form>
  );
}
