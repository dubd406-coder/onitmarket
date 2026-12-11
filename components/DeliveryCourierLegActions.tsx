"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { DELIVERY_FEE_CENTS, formatPrice } from "@/lib/delivery-pricing";
import type { DeliveryLegStatus } from "@/lib/delivery-types";

/**
 * Courier leg actions: claim an available leg at the offered fee,
 * bid lower to win it, counter-offer up when nobody has bitten,
 * mark picked up, mark delivered.
 *
 * Claiming POSTs to /api/delivery/legs/[id]/claim; bidding POSTs to
 * /api/delivery/legs/[id]/bid with { bid_cents }; counter-offers POST
 * to /api/delivery/legs/[id]/counter with { counter_cents } and only
 * take effect if the customer accepts and pays the difference;
 * status changes POST to /api/delivery/legs/[id]/status. Earnings
 * are always shown in dollars — the split lives server-side, never
 * in this UI.
 */
export default function DeliveryCourierLegActions({
  legId,
  status,
  offeredFeeCents,
  earningsCents,
  lowestBidCents,
}: {
  legId: string;
  status: DeliveryLegStatus;
  /** The customer's offered fee for this leg, in cents. */
  offeredFeeCents?: number;
  /** What the courier earns by claiming at the offered fee. */
  earningsCents?: number;
  /** The lowest open bid on this leg, in cents (null if none). */
  lowestBidCents?: number | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showBid, setShowBid] = useState(false);
  const [bidDollars, setBidDollars] = useState("");
  const [showCounter, setShowCounter] = useState(false);
  const [counterDollars, setCounterDollars] = useState("");

  async function call(url: string, body: unknown, key: string) {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Couldn't update the delivery.");
        return;
      }
      if (data.won) {
        setNotice(
          `You won it for ${formatPrice(data.agreed_fee_cents)} — you'll earn ${formatPrice(data.courier_earnings_cents)}.`
        );
      } else if (typeof data.counter_cents === "number") {
        setNotice(
          `Counter-offer sent at ${formatPrice(data.counter_cents)} — it's yours only if the customer accepts. You'd earn ${formatPrice(data.courier_earnings_cents)}.`
        );
      } else if (typeof data.courier_earnings_cents === "number") {
        setNotice(
          `Bid placed at ${formatPrice(data.bid_cents)} — you'd earn ${formatPrice(data.courier_earnings_cents)} if it wins.`
        );
      }
      setShowBid(false);
      setBidDollars("");
      setShowCounter(false);
      setCounterDollars("");
      router.refresh();
    } catch {
      setError("Couldn't update the delivery. Try again.");
    } finally {
      setBusy(null);
    }
  }

  const minBid = DELIVERY_FEE_CENTS / 100;
  const maxBid =
    offeredFeeCents !== undefined
      ? (offeredFeeCents - 1) / 100
      : undefined;

  return (
    <div>
      <div className="row-actions">
        {status === "pending" && (
          <>
            <button
              className="btn small"
              type="button"
              disabled={busy !== null}
              onClick={() => call(`/api/delivery/legs/${legId}/claim`, {}, "claim")}
            >
              {busy === "claim"
                ? "…"
                : earningsCents !== undefined
                  ? `Accept — earn ${formatPrice(earningsCents)}`
                  : "Claim this delivery"}
            </button>
            {offeredFeeCents !== undefined && offeredFeeCents > DELIVERY_FEE_CENTS && (
              <button
                className="btn ghost small"
                type="button"
                disabled={busy !== null}
                onClick={() => setShowBid((v) => !v)}
              >
                Bid lower
              </button>
            )}
            {offeredFeeCents !== undefined &&
              (lowestBidCents === null || lowestBidCents === undefined) && (
                <button
                  className="btn ghost small"
                  type="button"
                  disabled={busy !== null}
                  onClick={() => setShowCounter((v) => !v)}
                >
                  Offer up
                </button>
              )}
          </>
        )}
        {status === "assigned" && (
          <button
            className="btn small"
            type="button"
            disabled={busy !== null}
            onClick={() =>
              call(`/api/delivery/legs/${legId}/status`, { status: "picked_up" }, "picked_up")
            }
          >
            {busy === "picked_up" ? "…" : "Mark picked up"}
          </button>
        )}
        {status === "picked_up" && (
          <button
            className="btn small"
            type="button"
            disabled={busy !== null}
            onClick={() =>
              call(`/api/delivery/legs/${legId}/status`, { status: "delivered" }, "delivered")
            }
          >
            {busy === "delivered" ? "…" : "Mark delivered"}
          </button>
        )}
      </div>
      {status === "pending" && showBid && (
        <div style={{ marginTop: 8 }}>
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
            Your bid: $
            <input
              type="number"
              min={minBid}
              max={maxBid}
              step={0.5}
              value={bidDollars}
              onChange={(e) => setBidDollars(e.target.value)}
              style={{ width: 80 }}
              aria-label="Your bid for this delivery"
            />
            <button
              className="btn small"
              type="button"
              disabled={busy !== null || !bidDollars}
              onClick={() =>
                call(
                  `/api/delivery/legs/${legId}/bid`,
                  { bid_cents: Math.round(Number(bidDollars) * 100) },
                  "bid"
                )
              }
            >
              {busy === "bid" ? "…" : "Place bid"}
            </button>
          </label>
          <p className="muted" style={{ fontSize: 12, marginTop: 4 }}>
            Minimum {formatPrice(DELIVERY_FEE_CENTS)}, below the{" "}
            {offeredFeeCents !== undefined
              ? formatPrice(offeredFeeCents)
              : ""}{" "}
            offered. Bidding closes 15 minutes after the order is placed —
            lowest bid wins when the order is ready. Accepting at the
            offered amount works anytime.
            {lowestBidCents !== null && lowestBidCents !== undefined && (
              <> Lowest bid so far: {formatPrice(lowestBidCents)}.</>
            )}
          </p>
        </div>
      )}
      {status === "pending" && showCounter && (
        <div style={{ marginTop: 8 }}>
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
            I'll do it for: $
            <input
              type="number"
              min={
                offeredFeeCents !== undefined
                  ? (offeredFeeCents + 50) / 100
                  : undefined
              }
              step={0.5}
              value={counterDollars}
              onChange={(e) => setCounterDollars(e.target.value)}
              style={{ width: 80 }}
              aria-label="Your counter-offer for this delivery"
            />
            <button
              className="btn small"
              type="button"
              disabled={busy !== null || !counterDollars}
              onClick={() =>
                call(
                  `/api/delivery/legs/${legId}/counter`,
                  { counter_cents: Math.round(Number(counterDollars) * 100) },
                  "counter"
                )
              }
            >
              {busy === "counter" ? "…" : "Send offer"}
            </button>
          </label>
          <p className="muted" style={{ fontSize: 12, marginTop: 4 }}>
            Nobody&apos;s bitten at{" "}
            {offeredFeeCents !== undefined
              ? formatPrice(offeredFeeCents)
              : "the offered amount"}
            , so you can ask for more. The customer has to accept —
            nothing is yours until they do.
          </p>
        </div>
      )}
      {notice && <p className="form-ok">{notice}</p>}
      {error && <p className="form-error">{error}</p>}
    </div>
  );
}
