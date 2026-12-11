"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatPrice } from "@/lib/delivery-pricing";

export interface CounterOffer {
  id: string;
  legId: string;
  placeName: string;
  counterCents: number;
  offeredCents: number;
  courierUsername: string | null;
}

/**
 * Courier counter-offers up on the customer's order page. A courier
 * asked for more than the offered delivery fee because nobody bit.
 * Accepting starts a Stripe Checkout for ONLY the extra amount;
 * the delivery is the courier's once that payment confirms.
 * Declining costs nothing and the delivery stays open.
 */
export default function DeliveryCounterOffers({
  offers,
}: {
  offers: CounterOffer[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (offers.length === 0) return null;

  async function accept(offer: CounterOffer) {
    setBusy(`accept-${offer.id}`);
    setError(null);
    try {
      const res = await fetch(
        `/api/delivery/legs/${offer.legId}/counter/${offer.id}/accept`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok || !data.url) {
        setError(data.error ?? "Couldn't start checkout. Try again.");
        return;
      }
      window.location.href = data.url;
    } catch {
      setError("Couldn't start checkout. Try again.");
    } finally {
      setBusy(null);
    }
  }

  async function decline(offer: CounterOffer) {
    setBusy(`decline-${offer.id}`);
    setError(null);
    try {
      const res = await fetch(
        `/api/delivery/legs/${offer.legId}/counter/${offer.id}/decline`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Couldn't decline that offer.");
        return;
      }
      router.refresh();
    } catch {
      setError("Couldn't decline that offer. Try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <h3>A courier will do it for a little more</h3>
      <p className="muted" style={{ fontSize: 14 }}>
        No courier has taken your delivery at the amount you offered
        yet. You can accept a counter-offer below — you only pay the
        extra — or wait and hope a courier takes it at your amount.
      </p>
      {offers.map((offer) => {
        const extra = offer.counterCents - offer.offeredCents;
        return (
          <div key={offer.id} className="menu-row">
            <div>
              <h4>
                {offer.placeName} — {formatPrice(offer.counterCents)}
              </h4>
              <p>
                {offer.courierUsername
                  ? `courier @${offer.courierUsername} · `
                  : ""}
                you offered {formatPrice(offer.offeredCents)}, so{" "}
                {formatPrice(extra)} extra
              </p>
            </div>
            <div className="row-actions">
              <button
                className="btn small"
                type="button"
                disabled={busy !== null}
                onClick={() => accept(offer)}
              >
                {busy === `accept-${offer.id}`
                  ? "…"
                  : `Accept — pay ${formatPrice(extra)} extra`}
              </button>
              <button
                className="btn ghost small"
                type="button"
                disabled={busy !== null}
                onClick={() => decline(offer)}
              >
                {busy === `decline-${offer.id}` ? "…" : "No thanks"}
              </button>
            </div>
          </div>
        );
      })}
      {error && <p className="form-error">{error}</p>}
    </div>
  );
}
