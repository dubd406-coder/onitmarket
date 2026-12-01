"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getBrowserSupabase } from "@/lib/supabase-client";
import type { TradeProposal, TradeStatus, TradeType } from "@/lib/types";

/**
 * Actions on a trade proposal.
 * - `canRespond` is the person the proposal is addressed to: the
 *   listing's seller for an original proposal, or the proposer of the
 *   original proposal for a counter-offer. They can accept, decline,
 *   or counter it.
 * - The proposer can withdraw a proposed trade.
 * - Once accepted, either participant can mark the trade completed.
 * A counter is a new proposal that answers the original; the original
 * moves to "countered" and the counter becomes the live proposal.
 */
export default function TradeActions({
  trade,
  canRespond,
  isProposer,
  isParticipant,
}: {
  trade: TradeProposal;
  canRespond: boolean;
  isProposer: boolean;
  isParticipant: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showCounter, setShowCounter] = useState(false);
  const [counterType, setCounterType] = useState<TradeType>(trade.trade_type);
  const [counterTitle, setCounterTitle] = useState("");
  const [counterDescription, setCounterDescription] = useState("");
  const [counterMessage, setCounterMessage] = useState("");

  async function updateStatus(status: TradeStatus) {
    setError("");
    const supabase = getBrowserSupabase();
    if (!supabase) {
      setError("Supabase isn't connected yet.");
      return;
    }
    setBusy(true);
    const { error } = await supabase
      .from("trade_proposals")
      .update({ status })
      .eq("id", trade.id);
    setBusy(false);
    if (error) {
      setError(error.message);
      return;
    }
    router.refresh();
  }

  async function submitCounter(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const supabase = getBrowserSupabase();
    if (!supabase) {
      setError("Supabase isn't connected yet.");
      return;
    }
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      router.push("/auth/sign-in");
      return;
    }
    setBusy(true);
    // The counter is a new proposal from the seller, pointing back at
    // the original; the original moves to "countered".
    const { error: insertError } = await supabase
      .from("trade_proposals")
      .insert({
        listing_id: trade.listing_id,
        proposer_id: userData.user.id,
        trade_type: counterType,
        offer_title: counterTitle.trim(),
        offer_description: counterDescription.trim() || null,
        message: counterMessage.trim() || null,
        counter_of: trade.id,
      });
    if (insertError) {
      setError(insertError.message);
      setBusy(false);
      return;
    }
    const { error: updateError } = await supabase
      .from("trade_proposals")
      .update({ status: "countered" })
      .eq("id", trade.id);
    setBusy(false);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setShowCounter(false);
    router.refresh();
  }

  return (
    <div>
      <div className="row-actions">
        {canRespond && trade.status === "proposed" && (
          <>
            <button className="btn small" disabled={busy} onClick={() => updateStatus("accepted")}>
              Accept
            </button>
            <button className="btn ghost small" disabled={busy} onClick={() => updateStatus("declined")}>
              Decline
            </button>
            <button
              className="btn ghost small"
              disabled={busy}
              onClick={() => setShowCounter((v) => !v)}
            >
              Counter
            </button>
          </>
        )}
        {isProposer && trade.status === "proposed" && (
          <button className="btn ghost small" disabled={busy} onClick={() => updateStatus("withdrawn")}>
            Withdraw
          </button>
        )}
        {isParticipant && trade.status === "accepted" && (
          <button className="btn small" disabled={busy} onClick={() => updateStatus("completed")}>
            Mark completed
          </button>
        )}
      </div>

      {showCounter && (
        <form className="form" style={{ marginTop: 12 }} onSubmit={submitCounter}>
          <label>
            Your counter-offer type
            <select
              value={counterType}
              onChange={(e) => setCounterType(e.target.value as TradeType)}
            >
              <option value="item-for-item">Item for Item</option>
              <option value="item-for-work">Item for Work</option>
              <option value="work-for-work">Work for Work</option>
            </select>
          </label>
          <label>
            What are you offering instead?
            <input
              value={counterTitle}
              onChange={(e) => setCounterTitle(e.target.value)}
              placeholder="Your counter-offer"
              required
              maxLength={120}
            />
          </label>
          <label>
            Describe it
            <textarea
              value={counterDescription}
              onChange={(e) => setCounterDescription(e.target.value)}
              placeholder="Condition, what's included, when you're available…"
            />
          </label>
          <label>
            Message
            <textarea
              value={counterMessage}
              onChange={(e) => setCounterMessage(e.target.value)}
              placeholder="Why this works better for you…"
            />
          </label>
          <div className="row-actions">
            <button className="btn small" type="submit" disabled={busy}>
              {busy ? "Sending…" : "Send counter-offer"}
            </button>
            <button
              className="btn ghost small"
              type="button"
              disabled={busy}
              onClick={() => setShowCounter(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {error && <p className="form-error">{error}</p>}
    </div>
  );
}
