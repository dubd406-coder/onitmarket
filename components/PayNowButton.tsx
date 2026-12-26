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
  stablecoinEnabled = false,
}: {
  listingId: string;
  label?: string;
  /** Server-passed flag (STABLECOIN_CHECKOUT_ENABLED). Off = card only. */
  stablecoinEnabled?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function startCheckout(paymentMethod: "card" | "stablecoin" = "card") {
    setError("");
    setBusy(true);
    let res: Response;
    try {
      res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listing_id: listingId, payment_method: paymentMethod }),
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
      <button className="btn" disabled={busy} onClick={() => startCheckout("card")}>
        {busy ? "Starting checkout…" : label}
      </button>
      {stablecoinEnabled && (
        <>
          <button
            className="btn ghost"
            disabled={busy}
            onClick={() => startCheckout("stablecoin")}
            style={{ marginLeft: 10 }}
          >
            Pay with USDC
          </button>
          <p className="muted" style={{ fontSize: 13, marginTop: 6 }}>
            USDC payment settles in USD through Stripe.
          </p>
        </>
      )}
      {error && (
        <p className="form-error" style={{ marginTop: 8 }}>
          {error}
        </p>
      )}
    </div>
  );
}
