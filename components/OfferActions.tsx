"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getBrowserSupabase } from "@/lib/supabase-client";

/** Accept / decline buttons for an offer the seller received. */
export default function OfferActions({ offerId }: { offerId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function setStatus(status: "accepted" | "declined") {
    setError("");
    const supabase = getBrowserSupabase();
    if (!supabase) {
      setError("Supabase isn't connected yet.");
      return;
    }
    setBusy(true);
    const { error } = await supabase
      .from("offers")
      .update({ status })
      .eq("id", offerId);
    setBusy(false);
    if (error) {
      setError(error.message);
      return;
    }
    router.refresh();
  }

  return (
    <div className="row-actions">
      <button className="btn small" disabled={busy} onClick={() => setStatus("accepted")}>
        Accept
      </button>
      <button className="btn ghost small" disabled={busy} onClick={() => setStatus("declined")}>
        Decline
      </button>
      {error && <span className="form-error">{error}</span>}
    </div>
  );
}
