"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { DEMO_CATEGORIES, formatPrice } from "@/lib/demo-data";
import {
  CONDITIONS,
  estimateValue,
  formatGuidePrice,
  type Condition,
  type Estimate,
} from "@/lib/appraisal";
import { compSearchLinks, parseCompPrices, summarizeComps } from "@/lib/comps";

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
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [year, setYear] = useState("");
  const [compsInput, setCompsInput] = useState("");
  const [askingPrice, setAskingPrice] = useState("");
  const [estimate, setEstimate] = useState<Estimate | null>(null);
  const [requestState, setRequestState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [requestError, setRequestError] = useState("");
  const [savedAppraisalId, setSavedAppraisalId] = useState<string | null>(
    returnPayment === "cancelled" && returnAppraisalId ? returnAppraisalId : null
  );
  const [savedPaid, setSavedPaid] = useState(false);
  const [payState, setPayState] = useState<"idle" | "paying" | "done" | "error">("idle");
  const [payError, setPayError] = useState("");
  const [aiState, setAiState] = useState<
    "idle" | "loading" | "done" | "unavailable" | "error"
  >("idle");
  const [aiResult, setAiResult] = useState<{
    lowCents: number;
    highCents: number;
    confidence: string;
    reasoning: string;
    checks: string[];
  } | null>(null);
  const [aiError, setAiError] = useState("");

  function invalidate() {
    setEstimate(null);
    setAiState("idle");
    setAiResult(null);
    setRequestState("idle");
  }

  function onEstimate(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setEstimate(estimateValue(category, condition, `${title} ${brand} ${model} ${description}`));
    setRequestState("idle");
    setRequestError("");
    setAiState("idle");
    setAiResult(null);
    setAiError("");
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
    let res: Response;
    try {
      res = await fetch("/api/appraisals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          category,
          condition,
          description: [
            brand.trim() && `Brand: ${brand.trim()}`,
            model.trim() && `Model: ${model.trim()}`,
            year.trim() && `Year: ${year.trim()}`,
            description.trim(),
            compsInput.trim() &&
              `User-found sold prices (unverified): ${compsInput.trim()}`,
          ]
            .filter(Boolean)
            .join("\n"),
          askingPriceCents: askingPriceCents(),
          listingId: prefillListing || null,
        }),
      });
    } catch {
      setRequestError("Couldn't reach the server. Please try again.");
      setRequestState("error");
      return;
    }
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setSavedAppraisalId(data.id ?? null);
      setSavedPaid(data.paid === true);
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
    } else if (res.ok && data.paid === true) {
      // Free appraisal — submitted for review, no checkout.
      setSavedPaid(true);
      setPayState("done");
    } else {
      setPayError(data.error ?? "Something went wrong. Please try again.");
      setPayState("error");
    }
  }

  async function onAiAppraisal() {
    setAiState("loading");
    setAiError("");
    let res: Response;
    try {
      res = await fetch("/api/appraisals/ai-estimate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          category,
          condition,
          description: description.trim(),
          brand: brand.trim(),
          model: model.trim(),
          year: year.trim(),
          compPricesCents: parseCompPrices(compsInput),
        }),
      });
    } catch {
      setAiError("Couldn't reach the server. Please try again.");
      setAiState("error");
      return;
    }
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.available) {
      setAiResult({
        lowCents: data.lowCents,
        highCents: data.highCents,
        confidence: data.confidence ?? "low",
        reasoning: data.reasoning ?? "",
        checks: Array.isArray(data.checks) ? data.checks : [],
      });
      setAiState("done");
    } else if (res.ok && data.available === false) {
      setAiState("unavailable");
    } else {
      setAiError(
        data.error ?? "The AI appraisal didn't come back. Please try again."
      );
      setAiState("error");
    }
  }

  const askingCents = askingPriceCents();
  const askingNote =
    estimate && askingCents !== null
      ? askingCents < estimate.lowCents
        ? "Your asking price is below the estimated range — you may be able to ask for more."
        : askingCents > estimate.highCents
          ? "Your asking price is above the estimated range — buyers may expect a lower price."
          : "Your asking price is inside a very wide category range — that alone doesn't mean the price is right. Sold prices for the same item are the real check."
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
            Payment cancelled — your request is saved. Detailed appraisals
            are free now, so you can submit it without paying.
          </p>
          {returnAppraisalId && (
            <button
              className="btn dark"
              type="button"
              onClick={() => onPay(returnAppraisalId)}
              disabled={payState === "paying" || payState === "done"}
            >
              {payState === "paying"
                ? "Submitting…"
                : payState === "done"
                  ? "Submitted ✓"
                  : "Submit for free"}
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
            onChange={(e) => { setTitle(e.target.value); invalidate(); }}
            placeholder="e.g. Vintage film camera"
            required
          />
        </label>
        <label>
          Category
          <select value={category} onChange={(e) => { setCategory(e.target.value); invalidate(); }}>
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
            onChange={(e) => { setCondition(e.target.value as Condition); invalidate(); }}
          >
            {CONDITIONS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
          <label>
            Brand (optional)
            <input value={brand} onChange={(e) => { setBrand(e.target.value); invalidate(); }} placeholder="e.g. Canon" />
          </label>
          <label>
            Model (optional)
            <input value={model} onChange={(e) => { setModel(e.target.value); invalidate(); }} placeholder="e.g. AE-1" />
          </label>
          <label>
            Year (optional)
            <input value={year} onChange={(e) => { setYear(e.target.value); invalidate(); }} placeholder="e.g. 1978" />
          </label>
        </div>
        <label>
          Describe it (optional)
          <textarea
            value={description}
            onChange={(e) => { setDescription(e.target.value); invalidate(); }}
            placeholder="Working or untested? What's included (box, charger, manual)? Any flaws? What do the labels/markings say?"
            rows={3}
          />
        </label>
        <label>
          Sold prices you found for the same item (optional)
          <input
            value={compsInput}
            onChange={(e) => { setCompsInput(e.target.value); invalidate(); }}
            placeholder="e.g. 120, 95, 140 — sold prices, not asking prices"
            inputMode="decimal"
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
          {(() => {
            const comps = summarizeComps(parseCompPrices(compsInput));
            return comps ? (
              <>
                <div style={{ fontSize: 13, fontWeight: 700, color: "var(--muted)" }}>
                  BASED ON {comps.count} SOLD PRICE{comps.count === 1 ? "" : "S"} YOU FOUND
                </div>
                <div style={{ fontSize: 28, fontWeight: 900, marginTop: 4 }}>
                  {formatGuidePrice(comps.lowCents)} – {formatGuidePrice(comps.highCents)}
                </div>
                <p className="muted" style={{ marginTop: 8 }}>
                  Median sold price {formatGuidePrice(comps.medianCents)}.
                  Confidence: {comps.confidence} — we haven't verified these
                  sales, and condition/completeness differences matter.
                  {comps.outliersCents.length > 0 &&
                    " One or more prices looked like outliers and were left out of the range."}
                </p>
              </>
            ) : null;
          })()}
          <div style={{ fontSize: 13, fontWeight: 700, color: "var(--muted)", marginTop: 12 }}>
            CATEGORY GUIDE RANGE — CONFIDENCE: LOW
          </div>
          <div style={{ fontSize: 28, fontWeight: 900, marginTop: 4 }}>
            {formatGuidePrice(estimate.lowCents)} – {formatGuidePrice(estimate.highCents)}
          </div>
          <p className="muted" style={{ marginTop: 8 }}>
            {estimate.basis} A guide only, not a guarantee.
          </p>
          <h3 style={{ marginTop: 16 }}>Check real sold prices</h3>
          <p className="muted" style={{ fontSize: 14 }}>
            Sold is not asking. Match condition and completeness, include
            shipping, prefer the last 90 days, and trust the median — ignore
            the highest outlier.
          </p>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 8 }}>
            {compSearchLinks([brand, model, title].filter(Boolean).join(" ")).map((l) => (
              <a key={l.label} className="btn ghost" href={l.url} target="_blank" rel="noreferrer">
                {l.label} ↗
              </a>
            ))}
          </div>
          {askingNote && <p style={{ marginTop: 8 }}>{askingNote}</p>}
          <h3 style={{ marginTop: 16 }}>What moves the value</h3>
          <ul style={{ margin: "8px 0 0", paddingLeft: 20, display: "grid", gap: 6 }}>
            {estimate.factors.map((f) => (
              <li key={f} style={{ fontSize: 14 }}>
                {f}
              </li>
            ))}
          </ul>

          <div
            style={{
              borderTop: "1px solid var(--border)",
              marginTop: 20,
              paddingTop: 16,
            }}
          >
            <h3 style={{ marginTop: 0 }}>AI appraisal</h3>
            <p className="muted" style={{ fontSize: 14 }}>
              The guide above uses typical prices for the category. The AI
              reads your title, brand, model, and description and estimates
              a range from its market knowledge — it cannot see live sold
              listings, so treat it as a sharper guide, not proof.
            </p>
            {aiState === "idle" && (
              <button
                className="btn ghost"
                type="button"
                onClick={onAiAppraisal}
              >
                Get an AI appraisal
              </button>
            )}
            {aiState === "loading" && (
              <p className="muted">Asking the AI…</p>
            )}
            {aiState === "unavailable" && (
              <p className="muted">
                AI appraisals switch on once the key is added — the instant
                estimate above is the free guide for now.
              </p>
            )}
            {aiState === "error" && (
              <>
                <p className="form-error">{aiError}</p>
                <button
                  className="btn ghost"
                  type="button"
                  onClick={onAiAppraisal}
                >
                  Try again
                </button>
              </>
            )}
            {aiState === "done" && aiResult && (
              <div>
                <div style={{ fontSize: 22, fontWeight: 900 }}>
                  {formatPrice(aiResult.lowCents)} –{" "}
                  {formatPrice(aiResult.highCents)}
                </div>
                <p className="muted" style={{ fontSize: 13, marginTop: 4 }}>
                  AI estimate — confidence: {aiResult.confidence}. A guide,
                  not a guarantee.
                </p>
                {aiResult.reasoning && (
                  <p style={{ marginTop: 8 }}>{aiResult.reasoning}</p>
                )}
                {aiResult.checks.length > 0 && (
                  <>
                    <h4 style={{ marginTop: 12 }}>
                      Check these before you trust the price
                    </h4>
                    <ul
                      style={{
                        margin: "8px 0 0",
                        paddingLeft: 20,
                        display: "grid",
                        gap: 6,
                      }}
                    >
                      {aiResult.checks.map((c) => (
                        <li key={c} style={{ fontSize: 14 }}>
                          {c}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            )}
          </div>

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
                    : "Request a detailed appraisal — free"}
              </button>
            ) : (
              <Link className="btn ghost" href="/auth/sign-in">
                Sign in to request a detailed appraisal (free)
              </Link>
            )}
          </div>
          {requestState === "saved" && (
            <p className="form-ok" style={{ marginTop: 12 }}>
              {savedPaid
                ? "Request saved and submitted for review — it's free. We'll get back to you."
                : "Request saved. Submit it for review below."}
            </p>
          )}
          {requestState === "saved" && savedAppraisalId && !savedPaid && (
            <div style={{ marginTop: 16 }}>
              <button
                className="btn dark"
                type="button"
                onClick={() => onPay(savedAppraisalId)}
                disabled={payState === "paying" || payState === "done"}
              >
                {payState === "paying"
                  ? "Submitting…"
                  : payState === "done"
                    ? "Submitted ✓"
                    : "Submit for free"}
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
