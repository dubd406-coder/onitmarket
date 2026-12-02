"use client";

import { useState } from "react";

/**
 * "Promote" button (Phase 5C). Calls /api/listings/[id]/promote for
 * the seller's own listing and sends them to Stripe Checkout to pay
 * the flat promotion fee. The promotion only becomes active when
 * the webhook sees the completed session — paying is what turns it
 * on, and a second purchase extends it. Shows the server's error
 * (e.g. promotions not set up yet) instead of failing silently.
 * When Stripe isn't connected the route returns a clear 503.
 */
export default function PromoteButton({
  listingId,
  priceCents,
  days,
  label,
}: {
  listingId: string;
  priceCents: number;
  days: number;
  label?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const price = `$${(priceCents / 100).toFixed(2)}`;

  async function startCheckout() {
    setError("");
    setBusy(true);
    let res: Response;
    try {
      res = await fetch(`/api/listings/${listingId}/promote`, {
        method: "POST",
      });
    } catch {
      setBusy(false);
      setError("Couldn't reach the checkout server. Try again.");
      return;
    }
    const data = (await res.json().catch(() => ({}))) as {
      url?: string;
      error?: string;
    };
    setBusy(false);
    if (!res.ok || !data.url) {
      setError(data.error ?? "Checkout failed. Try again.");
      return;
    }
    window.location.href = data.url;
  }

  return (
    <div>
      <button className="btn" disabled={busy} onClick={startCheckout}>
        {busy
          ? "Starting checkout…"
          : (label ?? `Promote — ${price} for ${days} days`)}
      </button>
      {error && (
        <p className="form-error" style={{ marginTop: 8 }}>
          {error}
        </p>
      )}
    </div>
  );
}
