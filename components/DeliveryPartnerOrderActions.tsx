"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { DeliveryOrderStatus } from "@/lib/delivery-types";

/**
 * DeliveryPartner order actions: accept / decline, mark preparing, mark ready.
 * POSTs to /api/delivery/orders/[id]/status and refreshes the page.
 */
export default function DeliveryPartnerOrderActions({
  orderId,
  status,
}: {
  orderId: string;
  status: DeliveryOrderStatus;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function update(next: DeliveryOrderStatus) {
    setBusy(next);
    setError(null);
    try {
      const res = await fetch(`/api/delivery/orders/${orderId}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Couldn't update the order.");
        return;
      }
      router.refresh();
    } catch {
      setError("Couldn't update the order. Try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <div className="row-actions">
        {status === "placed" && (
          <>
            <button
              className="btn small"
              type="button"
              disabled={busy !== null}
              onClick={() => update("accepted")}
            >
              {busy === "accepted" ? "…" : "Accept order"}
            </button>
            <button
              className="btn danger small"
              type="button"
              disabled={busy !== null}
              onClick={() => update("cancelled")}
            >
              {busy === "cancelled" ? "…" : "Decline"}
            </button>
          </>
        )}
        {status === "accepted" && (
          <button
            className="btn small"
            type="button"
            disabled={busy !== null}
            onClick={() => update("preparing")}
          >
            {busy === "preparing" ? "…" : "Start preparing"}
          </button>
        )}
        {status === "preparing" && (
          <button
            className="btn small"
            type="button"
            disabled={busy !== null}
            onClick={() => update("ready")}
          >
            {busy === "ready" ? "…" : "Mark ready for pickup"}
          </button>
        )}
      </div>
      {error && <p className="form-error">{error}</p>}
    </div>
  );
}
