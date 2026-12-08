"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/**
 * "Release payout" button — sends an owed payout to the recipient's
 * Stripe Connect account via POST /api/delivery/payouts/[id]/release.
 * Only shown to the recipient (or an admin) on their dashboard.
 */
export default function DeliveryPayoutReleaseButton({ payoutId }: { payoutId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function release() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/delivery/payouts/${payoutId}/release`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Couldn't release the payout.");
        return;
      }
      router.refresh();
    } catch {
      setError("Couldn't release the payout. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span>
      <button
        className="btn small"
        type="button"
        onClick={release}
        disabled={busy}
      >
        {busy ? "…" : "Release payout"}
      </button>
      {error && <span className="form-error"> {error}</span>}
    </span>
  );
}
