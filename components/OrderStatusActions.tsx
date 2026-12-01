"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getBrowserSupabase } from "@/lib/supabase-client";
import type { OrderStatus } from "@/lib/types";

/**
 * Status buttons on the order detail page. Only the valid next step
 * is offered, and only to the side that may take it:
 *   paid → shipped      (seller)
 *   shipped → delivered (seller)
 *   delivered → completed (buyer or seller)
 * Updates go through the browser client, so the orders RLS update
 * policy (buyer or seller) is what permits them.
 */
export default function OrderStatusActions({
  orderId,
  status,
  isSeller,
  isBuyer,
}: {
  orderId: string;
  status: OrderStatus;
  isSeller: boolean;
  isBuyer: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function setStatus(next: OrderStatus) {
    setError("");
    const supabase = getBrowserSupabase();
    if (!supabase) {
      setError("Supabase isn't connected yet.");
      return;
    }
    setBusy(true);
    const { error } = await supabase
      .from("orders")
      .update({ status: next })
      .eq("id", orderId);
    setBusy(false);
    if (error) {
      setError(error.message);
      return;
    }
    router.refresh();
  }

  const actions: { next: OrderStatus; label: string; show: boolean }[] = [
    { next: "shipped", label: "Mark shipped", show: isSeller && status === "paid" },
    { next: "delivered", label: "Mark delivered", show: isSeller && status === "shipped" },
    {
      next: "completed",
      label: "Mark completed",
      show: (isBuyer || isSeller) && status === "delivered",
    },
  ];
  const visible = actions.filter((a) => a.show);
  if (visible.length === 0) return null;

  return (
    <div className="row-actions">
      {visible.map((a) => (
        <button
          key={a.next}
          className="btn small"
          disabled={busy}
          onClick={() => setStatus(a.next)}
        >
          {a.label}
        </button>
      ))}
      {error && <span className="form-error">{error}</span>}
    </div>
  );
}
