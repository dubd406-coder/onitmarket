"use client";

import { useState } from "react";

/**
 * "Buy now" / "Pay now" button. Calls /api/stripe/checkout for the
 * listing and sends the buyer to Stripe Checkout. Shows the server's
 * error (e.g. seller hasn't set up payments yet) instead of failing
 * silently. When Stripe isn't connected the route returns a clear
 * 503 and the message says so.
 */
export default function PayNowButton({
  listingId,
  label = "Buy now",
}: {
  listingId: string;
  label?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function startCheckout() {
    setError("");
    setBusy(true);
    let res: Response;
    try {
      res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listing_id: listingId }),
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
        {busy ? "Starting checkout…" : label}
      </button>
      {error && (
        <p className="form-error" style={{ marginTop: 8 }}>
          {error}
        </p>
      )}
    </div>
  );
}
