"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { DEMO_CATEGORIES, formatPrice } from "@/lib/demo-data";
import {
  CONDITIONS,
  estimateValue,
  type Condition,
  type Estimate,
} from "@/lib/appraisal";

/**
 * AppraiseForm — the /appraise form. Public: anyone can get an
 * instant estimate. The estimate is computed in the browser from
 * lib/appraisal.ts and is always labeled a guide, never a guarantee.
 * Signed-in users can also save a request for a detailed appraisal.
 */
export default function AppraiseForm({ signedIn }: { signedIn: boolean }) {
  const searchParams = useSearchParams();
  const prefillTitle = searchParams.get("title") ?? "";
  const prefillCategory = searchParams.get("category") ?? "";
  const prefillCondition = (searchParams.get("condition") ?? "") as Condition;
  const prefillListing = searchParams.get("listing") ?? "";
  const returnPayment = searchParams.get("payment");
  const returnAppraisalId = searchParams.get("appraisal") ?? "";

  const [title, setTitle] = useState(prefillTitle);
  const [category, setCategory] = useState(
    DEMO_CATEGORIES.some((c) => c.slug === prefillCategory)
      ? prefillCategory
      : "electronics"
  );
  const [condition, setCondition] = useState<Condition>(
    CONDITIONS.some((c) => c.value === prefillCondition) ? prefillCondition : "good"
  );
  const [description, setDescription] = useState("");
  const [askingPrice, setAskingPrice] = useState("");
  const [estimate, setEstimate] = useState<Estimate | null>(null);
  const [requestState, setRequestState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [requestError, setRequestError] = useState("");
  const [savedAppraisalId, setSavedAppraisalId] = useState<string | null>(
    returnPayment === "cancelled" && returnAppraisalId ? returnAppraisalId : null
  );
  const [payState, setPayState] = useState<"idle" | "paying" | "error">("idle");
  const [payError, setPayError] = useState("");

  function onEstimate(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setEstimate(estimateValue(category, condition));
    setRequestState("idle");
    setRequestError("");
  }

  function askingPriceCents(): number | null {
    const n = Number(askingPrice);
    return askingPrice.trim() !== "" && Number.isFinite(n) && n > 0
      ? Math.round(n * 100)
      : null;
  }

  async function onRequestDetailed() {
    if (!estimate) return;
    setRequestState("saving");
    setRequestError("");
    const res = await fetch("/api/appraisals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: title.trim(),
        category,
        condition,
        description: description.trim(),
        askingPriceCents: askingPriceCents(),
        listingId: prefillListing || null,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setSavedAppraisalId(data.id ?? null);
      setRequestState("saved");
    } else {
      setRequestError(data.error ?? "Something went wrong. Please try again.");
      setRequestState("error");
    }
  }

  async function onPay(appraisalId: string) {
    setPayState("paying");
    setPayError("");
    const res = await fetch(`/api/appraisals/${appraisalId}/pay`, {
      method: "POST",
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.url) {
      window.location.href = data.url as string;
    } else {
      setPayError(data.error ?? "Something went wrong. Please try again.");
      setPayState("error");
    }
  }

  const askingCents = askingPriceCents();
  const askingNote =
    estimate && askingCents !== null
      ? askingCents < estimate.lowCents
        ? "Your asking price is below the estimated range — you may be able to ask for more."
        : askingCents > estimate.highCents
          ? "Your asking price is above the estimated range — buyers may expect a lower price."
          : "Your asking price is inside the estimated range."
      : null;

  return (
    <div style={{ display: "grid", gap: 16 }}>
      {returnPayment === "success" && (
        <div className="card">
          <p className="form-ok" style={{ marginTop: 0 }}>
            Payment received — your detailed appraisal request is submitted
            and awaiting review. We will get back to you.
          </p>
        </div>
      )}
      {returnPayment === "cancelled" && (
        <div className="card">
          <p style={{ marginTop: 0 }}>
            Payment cancelled — your request is saved. You can pay the $5
            any time.
          </p>
          {returnAppraisalId && (
            <button
              className="btn dark"
              type="button"
              onClick={() => onPay(returnAppraisalId)}
              disabled={payState === "paying"}
            >
              {payState === "paying"
                ? "Starting checkout…"
                : "Pay $5 for your detailed appraisal"}
            </button>
          )}
          {payState === "error" && payError && (
            <p className="form-error" style={{ marginTop: 12 }}>
              {payError}
            </p>
          )}
        </div>
      )}
      <form className="form" onSubmit={onEstimate}>
        <label>
          What is it?
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Vintage film camera"
            required
          />
        </label>
        <label>
          Category
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            {DEMO_CATEGORIES.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.emoji} {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Condition
          <select
            value={condition}
            onChange={(e) => setCondition(e.target.value as Condition)}
          >
            {CONDITIONS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Describe it (optional)
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Brand, model, year, what's included, any flaws…"
            rows={3}
          />
        </label>
        <label>
          Asking price, if you have one (optional)
          <input
            value={askingPrice}
            onChange={(e) => setAskingPrice(e.target.value)}
            placeholder="e.g. 120"
            inputMode="decimal"
          />
        </label>
        <button className="btn dark" type="submit">
          Get my instant estimate
        </button>
      </form>

      {estimate && (
        <div className="card">
          <div style={{ fontSize: 13, fontWeight: 700, color: "var(--muted)" }}>
            ESTIMATED VALUE
          </div>
          <div style={{ fontSize: 28, fontWeight: 900, marginTop: 4 }}>
            {formatPrice(estimate.lowCents)} – {formatPrice(estimate.highCents)}
          </div>
          <p className="muted" style={{ marginTop: 8 }}>
            This is an instant estimate and a guide only, not a guarantee.
            The real price depends on the exact item, its condition, and
            what buyers are willing to pay.
          </p>
          {askingNote && <p style={{ marginTop: 8 }}>{askingNote}</p>}
          <h3 style={{ marginTop: 16 }}>What moves the value</h3>
          <ul style={{ margin: "8px 0 0", paddingLeft: 20, display: "grid", gap: 6 }}>
            {estimate.factors.map((f) => (
              <li key={f} style={{ fontSize: 14 }}>
                {f}
              </li>
            ))}
          </ul>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 20 }}>
            <Link className="btn dark" href="/listings/new">
              List it on ONIT
            </Link>
            {signedIn ? (
              <button
                className="btn ghost"
                type="button"
                onClick={onRequestDetailed}
                disabled={requestState === "saving" || requestState === "saved"}
              >
                {requestState === "saved"
                  ? "Request saved ✓"
                  : requestState === "saving"
                    ? "Saving…"
                    : "Request a detailed appraisal — $5"}
              </button>
            ) : (
              <Link className="btn ghost" href="/auth/sign-in">
                Sign in to request a detailed appraisal ($5)
              </Link>
            )}
          </div>
          {requestState === "saved" && (
            <p className="form-ok" style={{ marginTop: 12 }}>
              Request saved. Pay $5 to send it for review.
            </p>
          )}
          {requestState === "saved" && savedAppraisalId && (
            <div style={{ marginTop: 16 }}>
              <button
                className="btn dark"
                type="button"
                onClick={() => onPay(savedAppraisalId)}
                disabled={payState === "paying"}
              >
                {payState === "paying"
                  ? "Starting checkout…"
                  : "Pay $5 for your detailed appraisal"}
              </button>
              {payState === "error" && payError && (
                <p className="form-error" style={{ marginTop: 12 }}>
                  {payError}
                </p>
              )}
            </div>
          )}
          {requestState === "error" && requestError && (
            <p className="form-error" style={{ marginTop: 12 }}>{requestError}</p>
          )}
        </div>
      )}
    </div>
  );
}
