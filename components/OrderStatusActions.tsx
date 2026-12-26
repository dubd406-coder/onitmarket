"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { OrderStatus, PayoutStatus } from "@/lib/types";

/**
 * Status buttons on the order detail page. Only the valid next step
 * is offered, and only to the side that may take it:
 *   paid → shipped      (seller, with carrier + tracking — Phase 2b)
 *   shipped → delivered (buyer confirms receipt)
 *   delivered → completed (buyer)
 *
 * Shipping is the payout trigger (Phase 2b): the ship form calls
 * /api/orders/[id]/ship, which records tracking, marks the order
 * shipped, and releases the payout right away for a trusted seller
 * (verified + a completed deal). A new seller's payout stays held
 * until the order is completed — the "Mark completed" step then
 * calls /api/orders/[id]/release-payout, which releases it.
 * Delivered/completed go through /api/orders/[id]/status, which
 * only allows the buyer — a seller cannot self-complete a deal and
 * release a first-deal payout.
 */
const CARRIERS = ["USPS", "UPS", "FedEx", "DHL", "Other", "Local pickup"];

export default function OrderStatusActions({
  orderId,
  status,
  isSeller,
  isBuyer,
  payoutStatus,
  hasTracking,
  sellerTrusted,
}: {
  orderId: string;
  status: OrderStatus;
  isSeller: boolean;
  isBuyer: boolean;
  payoutStatus: PayoutStatus;
  hasTracking: boolean;
  sellerTrusted: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [carrier, setCarrier] = useState("USPS");
  const [tracking, setTracking] = useState("");
  const [showShipForm, setShowShipForm] = useState(false);

  async function setStatus(next: OrderStatus) {
    setError("");
    setNote("");
    setBusy(true);
    let payoutMessage = "";
    try {
      const res = await fetch(`/api/orders/${orderId}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBusy(false);
        setError(String(data.error ?? "Couldn't update the order."));
        return;
      }
      if (data.payout_message) payoutMessage = String(data.payout_message);
    } catch {
      setBusy(false);
      setError("Couldn't reach the server — try again.");
      return;
    }
    if (payoutMessage) setNote(payoutMessage);
    setBusy(false);
    router.refresh();
  }

  async function shipOrder() {
    setError("");
    setNote("");
    if (carrier !== "Local pickup" && !tracking.trim()) {
      setError("Add the tracking number — the payout releases once the item is on its way with tracking.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/orders/${orderId}/ship`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          carrier,
          tracking_number: tracking.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(String(data.error ?? "Couldn't mark the order shipped."));
        setBusy(false);
        return;
      }
      if (data.payout_message) setNote(String(data.payout_message));
      setShowShipForm(false);
      setTracking("");
    } catch {
      setError("Couldn't reach the server — try again.");
    }
    setBusy(false);
    router.refresh();
  }

  async function releasePayoutNow() {
    setError("");
    setNote("");
    setBusy(true);
    try {
      const res = await fetch(`/api/orders/${orderId}/release-payout`, {
        method: "POST",
      });
      const data = await res.json().catch(() => ({}));
      if (data.payout_message) setNote(String(data.payout_message));
      else if (!res.ok && data.error) setError(String(data.error));
    } catch {
      setError("Couldn't reach the server — try again.");
    }
    setBusy(false);
    router.refresh();
  }

  const showShip = isSeller && status === "paid";
  const showDelivered = isBuyer && status === "shipped";
  const showCompleted = isBuyer && status === "delivered";
  const showRelease =
    isSeller &&
    (payoutStatus === "held" || payoutStatus === "failed") &&
    (status === "completed" || (status === "shipped" && hasTracking));
  if (!showShip && !showDelivered && !showCompleted && !showRelease) {
    return (
      <>
        {note && <p className="muted" style={{ fontSize: 13 }}>{note}</p>}
      </>
    );
  }

  return (
    <div>
      <div className="row-actions">
        {showShip && !showShipForm && (
          <button
            className="btn small"
            disabled={busy}
            onClick={() => setShowShipForm(true)}
          >
            Mark shipped
          </button>
        )}
        {showDelivered && (
          <button
            className="btn small"
            disabled={busy}
            onClick={() => setStatus("delivered")}
          >
            Confirm delivered
          </button>
        )}
        {showCompleted && (
          <button
            className="btn small"
            disabled={busy}
            onClick={() => setStatus("completed")}
          >
            Mark completed
          </button>
        )}
        {showRelease && (
          <button
            className="btn small"
            disabled={busy}
            onClick={releasePayoutNow}
          >
            {payoutStatus === "failed" ? "Retry payout" : "Release payout"}
          </button>
        )}
      </div>

      {showShip && showShipForm && (
        <div className="form" style={{ marginTop: 12 }}>
          <label>
            Carrier
            <select
              value={carrier}
              onChange={(e) => setCarrier(e.target.value)}
              disabled={busy}
            >
              {CARRIERS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label>
            Tracking number
            <input
              value={tracking}
              onChange={(e) => setTracking(e.target.value)}
              placeholder="e.g. 9400 1234 5678 9000 0000 00"
              disabled={busy || carrier === "Local pickup"}
            />
          </label>
          {carrier === "Local pickup" ? (
            <p className="muted" style={{ fontSize: 13 }}>
              In-person handover — no tracking needed. The payout releases
              when the order is completed.
            </p>
          ) : sellerTrusted ? (
            <p className="muted" style={{ fontSize: 13 }}>
              Your payout releases as soon as this ships with tracking.
            </p>
          ) : (
            <p className="muted" style={{ fontSize: 13 }}>
              Your payout is held until this order is completed — this is
              your first deal. Ship it with tracking, and the payout
              releases once it&apos;s marked delivered and completed.
            </p>
          )}
          <div className="row-actions">
            <button className="btn small" disabled={busy} onClick={shipOrder}>
              Ship with tracking
            </button>
            <button
              className="btn ghost small"
              disabled={busy}
              onClick={() => {
                setShowShipForm(false);
                setError("");
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {error && <span className="form-error">{error}</span>}
      {note && <p className="muted" style={{ fontSize: 13 }}>{note}</p>}
    </div>
  );
}
