"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatPrice } from "@/lib/demo-data";
import { bidSummary, bidTypeLabel, bidTypeOf, isJobAuction } from "@/lib/auction";
import { bidBelowReserve } from "@/lib/reserve";
import type { Bid, Listing } from "@/lib/types";

/**
 * Seller picks the winning bid on an ended mixed or job auction.
 * The seller sees every bid — money, item, work, or combo — and
 * chooses the one they want. Money winners pay by card; item/work
 * winners arrange the swap with the seller.
 */
export default function AuctionWinnerPicker({
  listing,
  bids,
  reserveCents = null,
}: {
  listing: Listing;
  bids: Bid[];
  /** The seller's own reserve amount — owner view only. Picking a
      bid whose cash part is below it is allowed (the item/work
      value is the seller's call) but warned about explicitly. */
  reserveCents?: number | null;
}) {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string>(bids[0]?.id ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function onPick(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!selectedId) {
      setError("Pick a bid first.");
      return;
    }
    setSaving(true);
    const res = await fetch(`/api/auctions/${listing.id}/pick-winner`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bid_id: selectedId }),
    });
    const data = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) {
      setError(data.error ?? "Could not pick the winner. Please try again.");
      return;
    }
    setDone(true);
    router.refresh();
  }

  if (done) {
    return (
      <p className="form-ok">
        Winner picked — they&apos;ve been notified and messaged.
      </p>
    );
  }

  return (
    <form className="form" onSubmit={onPick}>
      <p className="muted" style={{ marginTop: 0 }}>
        {isJobAuction(listing)
          ? "Pick the worker for this job. They'll be notified and messaged so you can confirm the details."
          : "Money, items, and work don't compare by price — pick the bid you want. The winner is notified and messaged."}
      </p>
      <div style={{ display: "grid", gap: 10 }}>
        {bids.map((b) => (
          <label
            key={b.id}
            className="card"
            style={{
              display: "block",
              cursor: "pointer",
              borderColor:
                selectedId === b.id ? "var(--accent, #65a30d)" : undefined,
              margin: 0,
            }}
          >
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <input
                type="radio"
                name="winning-bid"
                checked={selectedId === b.id}
                onChange={() => setSelectedId(b.id)}
              />
              <span className="pill">{bidTypeLabel(bidTypeOf(b))}</span>
              <strong>@{b.bidder?.username ?? "bidder"}</strong>
              {bidBelowReserve(reserveCents, b) && (
                <span className="tag">Cash part below your reserve</span>
              )}
            </div>
            <p style={{ margin: "8px 0 0", fontWeight: 800 }}>
              {bidSummary(b, formatPrice)}
            </p>
            {b.item_description && <p className="muted">{b.item_description}</p>}
            {b.work_description && <p className="muted">{b.work_description}</p>}
            {b.message && <p>&ldquo;{b.message}&rdquo;</p>}
            <p className="muted" style={{ fontSize: 13, margin: "8px 0 0" }}>
              {new Date(b.created_at).toLocaleString()}
            </p>
          </label>
        ))}
      </div>
      {(() => {
        const selected = bids.find((b) => b.id === selectedId);
        return selected && bidBelowReserve(reserveCents, selected) && reserveCents ? (
          <p className="form-error">
            ⚠️ This bid&apos;s cash part is below your reserve price of{" "}
            {formatPrice(reserveCents)}. The item or work part may make up
            the difference — that&apos;s your call — but the cash alone
            doesn&apos;t reach your reserve.
          </p>
        ) : null;
      })()}
      {error && <p className="form-error">{error}</p>}
      <button className="btn" type="submit" disabled={saving || bids.length === 0}>
        {saving ? "Picking winner…" : "Pick this bid as the winner"}
      </button>
    </form>
  );
}
