import { Suspense } from "react";
import AppraiseForm from "@/components/AppraiseForm";
import { getCurrentUser } from "@/lib/supabase-server";

export const metadata = {
  title: "Get an estimate — ONIT Market",
  description:
    "Not sure what your item is worth? Get a free instant estimate before you buy or sell.",
};

/**
 * /appraise — a spot to get an item appraised before buying or
 * selling. The instant estimate is a guide based on typical prices
 * for the category and condition (see lib/appraisal.ts). Signed-in
 * users can also request a detailed appraisal, saved via
 * /api/appraisals.
 */
export default async function AppraisePage() {
  const user = await getCurrentUser();

  return (
    <main className="section">
      <div className="wrap" style={{ maxWidth: 720 }}>
        <div className="eyebrow">Know before you deal</div>
        <h1>Get an instant estimate</h1>
        <p className="muted">
          Buying or selling? Check what an item is typically worth first.
          Tell us what it is and what shape it&apos;s in, and we&apos;ll
          give you a free instant estimate — a guide to help you price
          it or judge a price, not a guarantee.
        </p>
        <div className="card" style={{ marginTop: 20 }}>
          <ul style={{ margin: 0, paddingLeft: 20, display: "grid", gap: 8 }}>
            <li>
              <strong>Instant estimate — always free.</strong>
            </li>
            <li>
              <strong>Detailed appraisal — $5 per request.</strong> Sellers
              pay before they list an item for sale; buyers pay when they
              want a detailed check on something they are thinking of buying.
            </li>
            <li>
              <strong>Free when buying with ONIT Money.</strong> Pay the $5
              up front and it is refunded when you check out with ONIT Money.
            </li>
          </ul>
        </div>
        <Suspense>
          <AppraiseForm signedIn={Boolean(user)} />
        </Suspense>
      </div>
    </main>
  );
}
