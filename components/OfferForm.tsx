"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getBrowserSupabase } from "@/lib/supabase-client";
import { acceptedOfferTypes } from "@/lib/auction";
import type { Listing, OfferKind, OfferType } from "@/lib/types";

/** Make an offer on a listing (cash, trade, work, or a combo). */
export default function OfferForm({ listing }: { listing: Listing }) {
  const router = useRouter();
  const [amount, setAmount] = useState("");
  const [offerType, setOfferType] = useState<OfferType>("cash");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  // On a Buy It Now listing, only offer what the seller said they'll
  // take. (Trade/work listings keep the old options.)
  const allowed: { value: OfferType; label: string }[] =
    listing.listing_type === "sale"
      ? [
          ...(acceptedOfferTypes(listing).includes("money" as OfferKind)
            ? [{ value: "cash" as OfferType, label: "Cash offer" }]
            : []),
          ...(acceptedOfferTypes(listing).includes("item" as OfferKind)
            ? [{ value: "trade" as OfferType, label: "Trade — offer an item" }]
            : []),
          ...(acceptedOfferTypes(listing).includes("work" as OfferKind)
            ? [{ value: "work" as OfferType, label: "Work — offer a service" }]
            : []),
          ...(acceptedOfferTypes(listing).length >= 2
            ? [{ value: "combo" as OfferType, label: "Combo — cash plus an item or work" }]
            : []),
        ]
      : [
          { value: "cash" as OfferType, label: "Cash offer" },
          { value: "trade" as OfferType, label: "Trade — offer an item" },
          { value: "work" as OfferType, label: "Work — offer a service" },
        ];
  const effectiveOfferType =
    allowed.some((o) => o.value === offerType) ? offerType : allowed[0]?.value ?? "cash";
  const isCash = effectiveOfferType === "cash" && listing.listing_type !== "trade" && listing.listing_type !== "work";
  const isCombo = effectiveOfferType === "combo";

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
      amount_cents:
        (isCash || isCombo) && amount
          ? Math.round(parseFloat(amount) * 100)
          : null,
      message: message.trim() || null,
      offer_type: effectiveOfferType,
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
        <select value={effectiveOfferType} onChange={(e) => setOfferType(e.target.value as OfferType)}>
          {allowed.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      {(isCash || isCombo) && (
        <label>
          {isCombo ? "Cash part of your offer (USD)" : "Your offer (USD)"}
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
      {isCombo && (
        <p className="muted" style={{ fontSize: 13, margin: 0 }}>
          Say what item or work goes with the cash in your message below.
        </p>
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
