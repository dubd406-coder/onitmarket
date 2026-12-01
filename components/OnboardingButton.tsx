"use client";

import { useState } from "react";

/**
 * Starts Stripe Connect Express onboarding for the signed-in seller.
 * Calls /api/stripe/onboarding and sends the seller to Stripe's
 * hosted onboarding flow. Shows the server's error (e.g. payments
 * aren't connected yet) instead of failing silently.
 */
export default function OnboardingButton({
  label = "Set up payments",
}: {
  label?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function startOnboarding() {
    setError("");
    setBusy(true);
    let res: Response;
    try {
      res = await fetch("/api/stripe/onboarding", { method: "POST" });
    } catch {
      setBusy(false);
      setError("Couldn't reach the server. Try again.");
      return;
    }
    const data = (await res.json().catch(() => ({}))) as {
      url?: string;
      error?: string;
    };
    setBusy(false);
    if (!res.ok || !data.url) {
      setError(data.error ?? "Couldn't start onboarding. Try again.");
      return;
    }
    window.location.href = data.url;
  }

  return (
    <div>
      <button className="btn" disabled={busy} onClick={startOnboarding}>
        {busy ? "Starting…" : label}
      </button>
      {error && (
        <p className="form-error" style={{ marginTop: 8 }}>
          {error}
        </p>
      )}
    </div>
  );
}
