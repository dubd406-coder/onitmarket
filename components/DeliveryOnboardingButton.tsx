"use client";

import { useState } from "react";

/**
 * "Set up payouts" button — starts (or resumes) Stripe Connect
 * onboarding for the signed-in user (partner or courier).
 * POSTs to /api/delivery/stripe/onboarding and follows the returned link.
 */
export default function DeliveryOnboardingButton({ label }: { label?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/delivery/stripe/onboarding", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Couldn't start onboarding.");
        return;
      }
      window.location.href = data.url;
    } catch {
      setError("Couldn't start onboarding. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button className="btn" type="button" onClick={start} disabled={busy}>
        {busy ? "Starting…" : label ?? "Set up payouts"}
      </button>
      {error && <p className="form-error">{error}</p>}
    </div>
  );
}
