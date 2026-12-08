"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCart } from "@/components/DeliveryCartProvider";
import { DELIVERY_FEE_CENTS, formatPrice } from "@/lib/delivery-pricing";

/**
 * Cart page. The cart lives in localStorage (see DeliveryCartProvider).
 * At checkout it splits into one delivery leg per place, each with
 * its own delivery fee — the split is shown here before you pay.
 * You set the delivery fee for each place: the minimum applies by
 * default, and offering more gets a courier to you faster.
 */
export default function CartPage() {
  const { lines, totals, totalsReady, demo, offeredFees, setOfferedFee, setQuantity, removeLine, clear } = useCart();
  const router = useRouter();
  const [address, setAddress] = useState({
    name: "",
    line1: "",
    line2: "",
    city: "Columbia Falls",
    state: "MT",
    postal_code: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function checkout() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/delivery/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: lines.map((l) => ({
            menu_item_id: l.menu_item_id,
            quantity: l.quantity,
          })),
          delivery_fees: offeredFees,
          delivery_address: address,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Couldn't start checkout.");
        return;
      }
      clear();
      router.push(data.url);
    } catch {
      setError("Couldn't start checkout. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (lines.length === 0) {
    return (
      <section className="section white">
        <div className="wrap">
          <h2>Your cart is empty.</h2>
          <p className="muted">
            Browse local places and add something to get started.
          </p>
          <Link className="btn" href="/delivery">
            Browse places →
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="section white">
      <div className="wrap">
        <h2>Your cart</h2>
        <p className="muted">
          One order can cover several places — each place is its own
          delivery leg. You set the delivery fee for each place
          (minimum {formatPrice(DELIVERY_FEE_CENTS)}); offering more
          gets a courier to you faster.
        </p>

        <div className="detail">
          <div>
            {totals.legs.map((leg) => (
              <div key={leg.partner_id} className="card" style={{ marginBottom: 16 }}>
                <h3 style={{ marginBottom: 4 }}>
                  <Link href={`/delivery/places/${leg.partner_id}`}>{leg.partner_name}</Link>
                </h3>
                <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>
                  Delivery leg · your courier sees this offer
                </p>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, marginBottom: 12 }}>
                  Delivery fee for this place: $
                  <input
                    type="number"
                    min={DELIVERY_FEE_CENTS / 100}
                    step={0.5}
                    value={((offeredFees[leg.partner_id] ?? leg.fee_cents) / 100).toFixed(2)}
                    onChange={(e) => {
                      const dollars = Number(e.target.value);
                      if (Number.isFinite(dollars)) {
                        setOfferedFee(
                          leg.partner_id,
                          Math.round(dollars * 100)
                        );
                      }
                    }}
                    style={{ width: 90 }}
                    aria-label={`Delivery fee for ${leg.partner_name}`}
                  />
                  <span className="muted" style={{ fontSize: 12 }}>
                    (minimum {formatPrice(DELIVERY_FEE_CENTS)} — offer more
                    for faster pickup)
                  </span>
                </label>
                {leg.lines.map((line) => (
                  <div key={line.menu_item_id} className="menu-row">
                    <div>
                      <h4>{line.name}</h4>
                      <p>{formatPrice(line.price_cents)} each</p>
                    </div>
                    <div className="row-actions" style={{ alignItems: "center" }}>
                      <button
                        className="btn ghost small"
                        type="button"
                        onClick={() =>
                          setQuantity(line.menu_item_id, line.quantity - 1)
                        }
                      >
                        −
                      </button>
                      <strong>{line.quantity}</strong>
                      <button
                        className="btn ghost small"
                        type="button"
                        onClick={() =>
                          setQuantity(line.menu_item_id, line.quantity + 1)
                        }
                      >
                        +
                      </button>
                      <span style={{ minWidth: 64, textAlign: "right", fontWeight: 800 }}>
                        {formatPrice(line.price_cents * line.quantity)}
                      </span>
                      <button
                        className="btn danger small"
                        type="button"
                        onClick={() => removeLine(line.menu_item_id)}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
                <p style={{ fontSize: 13, marginBottom: 0 }}>
                  {leg.partner_name} subtotal (menu prices):{" "}
                  <strong>{formatPrice(leg.subtotal_cents)}</strong>
                </p>
              </div>
            ))}
            <button className="btn ghost small" type="button" onClick={clear}>
              Clear cart
            </button>
          </div>

          <div className="card">
            <h3>Order summary</h3>
            {!totalsReady ? (
              <p className="muted">Calculating your total…</p>
            ) : (
            <div className="totals">
              <div className="row">
                <span>Items subtotal (menu prices)</span>
                <span>{formatPrice(totals.subtotal_cents)}</span>
              </div>
              <div className="row">
                <span>Service fee</span>
                <span>{formatPrice(totals.markup_cents)}</span>
              </div>
              <div className="row">
                <span>
                  Delivery ({totals.legs.length}{" "}
                  {totals.legs.length === 1 ? "leg" : "legs"} — your offers)
                </span>
                <span>{formatPrice(totals.delivery_fees_cents)}</span>
              </div>
              <div className="row total">
                <span>Total</span>
                <span>{formatPrice(totals.total_cents)}</span>
              </div>
            </div>
            )}
            <p className="muted" style={{ fontSize: 12 }}>
              Each place gets its full menu price; each courier gets the
              delivery amount shown for their leg. If a courier takes
              your delivery for less than you offered, the difference
              comes back to you.
            </p>

            <h3 style={{ marginTop: 20 }}>Delivery address</h3>
            <div className="form">
              <label>
                Name
                <input
                  value={address.name}
                  onChange={(e) => setAddress({ ...address, name: e.target.value })}
                  required
                />
              </label>
              <label>
                Street address
                <input
                  value={address.line1}
                  onChange={(e) => setAddress({ ...address, line1: e.target.value })}
                  required
                />
              </label>
              <label>
                Apt / suite (optional)
                <input
                  value={address.line2}
                  onChange={(e) => setAddress({ ...address, line2: e.target.value })}
                />
              </label>
              <label>
                City
                <input
                  value={address.city}
                  onChange={(e) => setAddress({ ...address, city: e.target.value })}
                  required
                />
              </label>
              <label>
                ZIP
                <input
                  value={address.postal_code}
                  onChange={(e) => setAddress({ ...address, postal_code: e.target.value })}
                  required
                />
              </label>
            </div>

            {error && <p className="form-error">{error}</p>}
            <button
              className="btn"
              type="button"
              style={{ width: "100%", marginTop: 16 }}
              onClick={checkout}
              disabled={
                busy ||
                demo ||
                !totalsReady ||
                !address.name.trim() ||
                !address.line1.trim() ||
                !address.postal_code.trim()
              }
            >
              {busy
                ? "Starting checkout…"
                : demo
                  ? "Delivery is setting up — checkout coming soon"
                  : !totalsReady
                    ? "Calculating total…"
                    : `Pay ${formatPrice(totals.total_cents)} with card`}
            </button>
            {demo && (
              <p className="form-error" style={{ marginTop: 12 }}>
                Delivery is setting up — check back soon. You can browse
                example places and build a cart, but checkout isn&apos;t
                live yet.
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
