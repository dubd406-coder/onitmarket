"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getBrowserSupabase } from "@/lib/supabase-client";
import { formatPrice } from "@/lib/demo-data";
import { acceptedOfferTypes, isJobAuction, isMissingColumnError } from "@/lib/auction";
import type { Listing, OfferKind } from "@/lib/types";

type BidChoice =
  | "money"
  | "item"
  | "work"
  | "combo-money-item"
  | "combo-money-work"
  | "combo-item-work";

const CHOICE_LABELS: Record<BidChoice, string> = {
  money: "💵 Money",
  item: "🔄 Item",
  work: "🔨 Work",
  "combo-money-item": "💵 + 🔄 Money + Item",
  "combo-money-work": "💵 + 🔨 Money + Work",
  "combo-item-work": "🔄 + 🔨 Item + Work",
};

/** Which bid choices a listing offers, from what the seller accepts. */
function bidChoices(listing: Listing): BidChoice[] {
  const accepted = acceptedOfferTypes(listing);
  const has = (k: OfferKind) => accepted.includes(k);
  const choices: BidChoice[] = [];
  if (has("money")) choices.push("money");
  if (has("item")) choices.push("item");
  if (has("work")) choices.push("work");
  if (has("money") && has("item")) choices.push("combo-money-item");
  if (has("money") && has("work")) choices.push("combo-money-work");
  if (has("item") && has("work")) choices.push("combo-item-work");
  return choices.length > 0 ? choices : ["money"];
}

/**
 * Place a bid on a live auction (signed-in users only).
 *
 * Money bids keep the old cash ladder (at least $1 over the top cash
 * bid). Item, work, and combo bids are judged by the seller, who
 * picks the winner when the clock runs out — so they carry what is
 * being offered instead of a price. On a job auction the bid is a
 * worker's price to do the job.
 */
export default function BidForm({
  listing,
  minBidCents,
}: {
  listing: Listing;
  minBidCents: number;
}) {
  const router = useRouter();
  const isJob = isJobAuction(listing);
  const choices = isJob ? [] : bidChoices(listing);
  const [choice, setChoice] = useState<BidChoice>(choices[0] ?? "money");
  const [amount, setAmount] = useState(
    isJob ? "" : (minBidCents / 100).toFixed(2)
  );
  const [itemTitle, setItemTitle] = useState("");
  const [itemDescription, setItemDescription] = useState("");
  const [workDescription, setWorkDescription] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const isMoney = !isJob && choice === "money";
  const isCombo = !isJob && choice.startsWith("combo");
  const needsCash = isMoney || choice === "combo-money-item" || choice === "combo-money-work";
  const needsItem = choice === "item" || choice === "combo-money-item" || choice === "combo-item-work";
  const needsWork = choice === "work" || choice === "combo-money-work" || choice === "combo-item-work";

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const supabase = getBrowserSupabase();
    if (!supabase) {
      setError("Supabase isn't connected yet — see SETUP.md to connect it.");
      return;
    }
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      router.push("/auth/sign-in");
      return;
    }

    // Work out the bid row for this choice.
    const cashCents =
      needsCash || isJob ? Math.round(parseFloat(amount) * 100) : 0;
    if (isMoney && (!Number.isFinite(cashCents) || cashCents < minBidCents)) {
      setError(`Your bid must be at least ${formatPrice(minBidCents)}.`);
      return;
    }
    if ((choice === "combo-money-item" || choice === "combo-money-work") &&
      (!Number.isFinite(cashCents) || cashCents <= 0)) {
      setError("A combo bid needs a cash amount over $0.");
      return;
    }
    if (isJob && (!Number.isFinite(cashCents) || cashCents <= 0)) {
      setError("Your price to do this job must be more than $0.");
      return;
    }
    if (needsItem && !itemTitle.trim()) {
      setError("Say what item you are offering.");
      return;
    }
    if (needsWork && !workDescription.trim()) {
      setError("Describe the work you are offering.");
      return;
    }

    const bidType = isJob
      ? "work"
      : isMoney
        ? "money"
        : isCombo
          ? "combo"
          : choice;
    const payload = {
      listing_id: listing.id,
      bidder_id: userData.user.id,
      amount_cents: isJob ? cashCents : needsCash ? cashCents : 0,
      bid_type: bidType,
      item_title: needsItem ? itemTitle.trim() : null,
      item_description: needsItem && itemDescription.trim() ? itemDescription.trim() : null,
      work_description: needsWork ? workDescription.trim() : null,
      message: message.trim() || null,
    };

    setSaving(true);
    let { error: insertError } = await supabase.from("bids").insert(payload);
    // Pre-migration fallback: the bids table has no bid_type column
    // yet, so money bids go in the old shape. Item/work/combo bids
    // can't be stored until the update is live.
    if (insertError && isMissingColumnError(insertError) && bidType === "money") {
      const retry = await supabase.from("bids").insert({
        listing_id: listing.id,
        bidder_id: userData.user.id,
        amount_cents: payload.amount_cents,
      });
      insertError = retry.error;
    }
    setSaving(false);
    if (insertError) {
      if (isMissingColumnError(insertError)) {
        setError(
          "Bids with items or work need the latest site update — please check back once it's live."
        );
      } else {
        setError(insertError.message);
      }
      return;
    }
    setDone(true);
    router.refresh();
  }

  if (done) {
    return (
      <p className="form-ok">
        {isJob
          ? "Quote sent — the poster picks a worker when the auction ends."
          : isMoney
            ? "Bid placed — you're the top bidder for now. Check back before the auction ends."
            : "Bid placed — the seller picks the winner when the auction ends. Check back then."}
      </p>
    );
  }

  if (isJob) {
    return (
      <form className="form" onSubmit={onSubmit}>
        <p className="muted" style={{ marginTop: 0 }}>
          This is a job — bid your price to do the work. The poster picks
          the worker when the auction ends.
          {listing.price_cents !== null && (
            <> The poster&apos;s budget is {formatPrice(listing.price_cents)}.</>
          )}
        </p>
        <label>
          Your price to do this job (USD)
          <input
            type="number"
            min="0.01"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
          />
        </label>
        <label>
          How you&apos;ll do it
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="When you can start, what you'll bring, how long it'll take…"
            required
          />
        </label>
        <p className="muted" style={{ fontSize: 13, margin: 0 }}>
          Bids are final. The poster picks the worker when the clock runs out.
        </p>
        {error && <p className="form-error">{error}</p>}
        <button className="btn" type="submit" disabled={saving}>
          {saving ? "Sending quote…" : "Bid to do this job"}
        </button>
      </form>
    );
  }

  return (
    <form className="form" onSubmit={onSubmit}>
      {choices.length > 1 && (
        <label>
          Bid with
          <select
            value={choice}
            onChange={(e) => setChoice(e.target.value as BidChoice)}
          >
            {choices.map((c) => (
              <option key={c} value={c}>
                {CHOICE_LABELS[c]}
              </option>
            ))}
          </select>
        </label>
      )}
      {choices.length === 1 && (
        <p className="muted" style={{ marginTop: 0 }}>
          This seller takes {CHOICE_LABELS[choices[0]].toLowerCase()} bids.
        </p>
      )}

      {needsCash && (
        <label>
          {isMoney
            ? `Your bid (USD) — minimum ${formatPrice(minBidCents)}`
            : "Cash part (USD)"}
          <input
            type="number"
            min={isMoney ? minBidCents / 100 : 0.01}
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
          />
        </label>
      )}
      {needsItem && (
        <>
          <label>
            What item are you offering?
            <input
              value={itemTitle}
              onChange={(e) => setItemTitle(e.target.value)}
              placeholder="Cordless drill, mountain bike…"
              required
              maxLength={120}
            />
          </label>
          <label>
            Describe the item
            <textarea
              value={itemDescription}
              onChange={(e) => setItemDescription(e.target.value)}
              placeholder="Condition, what's included…"
            />
          </label>
        </>
      )}
      {needsWork && (
        <label>
          What work are you offering?
          <textarea
            value={workDescription}
            onChange={(e) => setWorkDescription(e.target.value)}
            placeholder="Mow the lawn, fix the fence, a day of help…"
            required
          />
        </label>
      )}
      {!isMoney && (
        <label>
          Message to the seller
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Tell the seller about your bid…"
          />
        </label>
      )}
      <p className="muted" style={{ fontSize: 13, margin: 0 }}>
        {isMoney
          ? "Bids are final. The highest bid when the clock runs out wins."
          : "Bids are final. Money, items, and work don't compare by price — the seller picks the winner when the clock runs out."}
      </p>
      {error && <p className="form-error">{error}</p>}
      <button className="btn" type="submit" disabled={saving}>
        {saving ? "Placing bid…" : "Place bid"}
      </button>
    </form>
  );
}
