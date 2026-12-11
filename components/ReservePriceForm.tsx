"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatPrice } from "@/lib/demo-data";

/**
 * Owner-only reserve price control (Dec 11, 2026). Setting or
 * changing a reserve costs a flat $1 fee paid through Stripe
 * Checkout; the new amount only takes effect when the payment
 * clears (webhook). Removing a reserve is free. The amount is
 * shown here because this is the seller's own view — buyers only
 * ever see "Reserve met" / "Reserve not met".
 */
export default function ReservePriceForm({
  listingId,
  reserveCents,
  pendingReserveCents,
  feeCents,
}: {
  listingId: string;
  reserveCents: number | null;
  pendingReserveCents: number | null;
  feeCents: number;
}) {
  const router = useRouter();
  const [amount, setAmount] = useState(
    reserveCents ? String(reserveCents / 100) : ""
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const fee = `$${(feeCents / 100).toFixed(2)}`;

  async function submit(reserve_cents: number | null) {
    setError("");
    setNotice("");
    setBusy(true);
    let res: Response;
    try {
      res = await fetch(`/api/listings/${listingId}/reserve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reserve_cents }),
      });
    } catch {
      setBusy(false);
      setError("Couldn't reach the server. Try again.");
      return;
    }
    const data = (await res.json().catch(() => ({}))) as {
      url?: string;
      removed?: boolean;
      error?: string;
    };
    if (!res.ok) {
      setBusy(false);
      setError(data.error ?? "Couldn't update the reserve. Try again.");
      return;
    }
    if (data.url) {
      // Off to Stripe Checkout to pay the $1 fee. The reserve
      // takes effect when the payment clears.
      window.location.href = data.url;
      return;
    }
    setBusy(false);
    setNotice("Reserve removed — the auction will sell to the top bid.");
    router.refresh();
  }

  function onSet(e: React.FormEvent) {
    e.preventDefault();
    const cents = Math.round(parseFloat(amount) * 100);
    if (!Number.isFinite(cents) || cents <= 0) {
      setError("Enter a reserve price above $0.");
      return;
    }
    void submit(cents);
  }

  return (
    <div>
      {reserveCents ? (
        <p className="form-ok">
          Reserve price: <strong>{formatPrice(reserveCents)}</strong> — only
          you can see this amount. Buyers see whether the reserve is met,
          never the number. If bidding ends below it, the item doesn&apos;t
          sell.
        </p>
      ) : (
        <p className="muted">
          Set a reserve — the lowest price you&apos;ll accept. If bidding
          ends below it, the item doesn&apos;t sell and you can relist it.
          Buyers see only whether the reserve is met, never the amount.
        </p>
      )}
      {pendingReserveCents ? (
        <p className="muted" style={{ fontSize: 13 }}>
          A reserve of {formatPrice(pendingReserveCents)} is waiting on its{" "}
          {fee} fee payment — it takes effect as soon as that payment
          clears.
        </p>
      ) : null}
      <form className="form" onSubmit={onSet} style={{ marginTop: 8 }}>
        <label>
          {reserveCents ? "Change reserve price (USD)" : "Reserve price (USD)"}
          <input
            type="number"
            min="0.01"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="100.00"
            required
          />
        </label>
        <button className="btn" type="submit" disabled={busy}>
          {busy
            ? "Starting checkout…"
            : reserveCents
              ? `Change reserve — ${fee} fee`
              : `Set reserve — ${fee} fee`}
        </button>
        <p className="muted" style={{ fontSize: 13, margin: 0 }}>
          Setting or changing a reserve costs a one-time {fee} fee. The
          reserve takes effect as soon as the payment clears.
        </p>
      </form>
      {reserveCents ? (
        <button
          className="btn ghost small"
          type="button"
          disabled={busy}
          onClick={() => void submit(null)}
          style={{ marginTop: 8 }}
        >
          Remove reserve (free)
        </button>
      ) : null}
      {notice && (
        <p className="form-ok" style={{ marginTop: 8 }}>
          {notice}
        </p>
      )}
      {error && (
        <p className="form-error" style={{ marginTop: 8 }}>
          {error}
        </p>
      )}
    </div>
  );
}
