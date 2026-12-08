"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/** "Become a courier" — switches the signed-in user's role to courier. */
export default function DeliveryBecomeCourierButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function become() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/delivery/profile/role", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "courier" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Couldn't switch your role.");
        return;
      }
      router.refresh();
    } catch {
      setError("Couldn't switch your role. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button className="btn" type="button" onClick={become} disabled={busy}>
        {busy ? "…" : "Become a courier"}
      </button>
      {error && <p className="form-error">{error}</p>}
    </div>
  );
}
