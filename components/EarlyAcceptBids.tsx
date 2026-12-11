"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatPrice } from "@/lib/demo-data";
import { bidSummary, bidTypeLabel, bidTypeOf } from "@/lib/auction";
import { bidBelowReserve } from "@/lib/reserve";
import type { Bid } from "@/lib/types";

/**
 * Owner-only early accept (Dec 11, 2026): the seller can accept
 * any current bid before the clock runs out, ending the auction
 * immediately — or let the clock run out instead. Two-step
 * confirm on every accept. Accepting a bid whose cash part is
 * below the seller's own reserve is allowed, but the confirm
 * step says so explicitly first.
 */
export default function EarlyAcceptBids({
  listingId,
  bids,
  reserveCents,
}: {
  listingId: string;
  bids: Bid[];
  /** The seller's own reserve amount — owner view only. */
  reserveCents: number | null;
}) {
  const router = useRouter();
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function onAccept(bid: Bid) {
    setError("");
    setBusyId(bid.id);
    let res: Response;
    try {
      res = await fetch(`/api/auctions/${listingId}/accept-bid`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bid_id: bid.id }),
      });
    } catch {
      setBusyId(null);
      setError("Couldn't reach the server. Try again.");
      return;
    }
    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
    };
    setBusyId(null);
    if (!res.ok) {
      setError(data.error ?? "Could not accept that bid. Please try again.");
      return;
    }
    setDone(true);
    router.refresh();
  }

  if (done) {
    return (
      <p className="form-ok">
        Bid accepted — the auction is over and the winner has been notified
        and messaged.
      </p>
    );
  }
  if (bids.length === 0) return null;

  return (
    <div style={{ marginTop: 16 }}>
      <h4 style={{ margin: "0 0 4px" }}>Accept a bid early</h4>
      <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>
        You don&apos;t have to wait for the clock. Accept any bid now and
        the auction ends right away — or let it run and take the top bid
        (or your pick) at the end.
      </p>
      <div style={{ display: "grid", gap: 10 }}>
        {bids.map((b) => {
          const below = bidBelowReserve(reserveCents, b);
          const confirming = confirmId === b.id;
          return (
            <div key={b.id} className="card" style={{ margin: 0 }}>
              <div
                style={{
                  display: "flex",
                  gap: 8,
                  alignItems: "center",
                  flexWrap: "wrap",
                }}
              >
                <span className="pill">{bidTypeLabel(bidTypeOf(b))}</span>
                <strong>@{b.bidder?.username ?? "bidder"}</strong>
                {below && <span className="tag">Below your reserve</span>}
              </div>
              <p style={{ margin: "8px 0 0", fontWeight: 800 }}>
                {bidSummary(b, formatPrice)}
              </p>
              {b.item_description && (
                <p className="muted">{b.item_description}</p>
              )}
              {b.work_description && (
                <p className="muted">{b.work_description}</p>
              )}
              {b.message && <p>&ldquo;{b.message}&rdquo;</p>}
              {!confirming ? (
                <button
                  className="btn ghost small"
                  type="button"
                  style={{ marginTop: 8 }}
                  onClick={() => setConfirmId(b.id)}
                >
                  Accept this bid now
                </button>
              ) : (
                <div style={{ marginTop: 8 }}>
                  <p style={{ margin: "0 0 8px", fontWeight: 700 }}>
                    End the auction now and accept{" "}
                    {bidSummary(b, formatPrice)} from @
                    {b.bidder?.username ?? "bidder"}?
                  </p>
                  {below && reserveCents ? (
                    <p className="form-error" style={{ margin: "0 0 8px" }}>
                      ⚠️ This bid&apos;s cash part is below your reserve
                      price of {formatPrice(reserveCents)}. Accepting it
                      means selling for less than your reserve — it&apos;s
                      your item, so you can, but make sure that&apos;s what
                      you want.
                    </p>
                  ) : null}
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button
                      className="btn small"
                      type="button"
                      disabled={busyId === b.id}
                      onClick={() => void onAccept(b)}
                    >
                      {busyId === b.id
                        ? "Accepting…"
                        : below
                          ? "Yes, accept below my reserve"
                          : "Yes, accept and end the auction"}
                    </button>
                    <button
                      className="btn ghost small"
                      type="button"
                      disabled={busyId === b.id}
                      onClick={() => setConfirmId(null)}
                    >
                      Keep the auction running
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {error && (
        <p className="form-error" style={{ marginTop: 8 }}>
          {error}
        </p>
      )}
    </div>
  );
}
