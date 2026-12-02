"use client";

import { useMemo, useState } from "react";
import {
  EXAMPLE_PRODUCTS,
  DROPSHIP_PROVIDERS,
  getDropShipProvider,
} from "@/lib/dropship";
import type { DropShipProviderId } from "@/lib/dropship";
import { formatPrice } from "@/lib/demo-data";

export default function CatalogPage() {
  const [provider, setProvider] = useState<DropShipProviderId | "all">("all");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return EXAMPLE_PRODUCTS.filter((d) => {
      const matchesProvider = provider === "all" || d.providerId === provider;
      const matchesText =
        !q ||
        `${d.title} ${d.description} ${d.category}`
          .toLowerCase()
          .includes(q);
      return matchesProvider && matchesText;
    });
  }, [provider, query]);

  return (
    <section className="section white">
      <div className="wrap">
        <div className="intro">
          <div className="eyebrow">Dropshipping Catalog</div>
          <h2>Shop the catalog — shipped by our suppliers.</h2>
          <p className="muted">
            Catalog goods with in-app checkout, shipped straight from
            the supplier to your door. ONIT holds no inventory and no
            warehouse — the supplier ships it.
          </p>
        </div>

        <div className="notice" style={{ marginBottom: 20 }}>
          <strong>Preview — example products only.</strong> No supplier
          is connected yet, so every product below is an example: the
          prices and supplier costs are examples, not live prices, and
          nothing here checks out. Once Derrick joins each supplier,
          real products with live prices will replace these examples.
        </div>

        <div className="tools">
          <input
            type="search"
            placeholder="Search the catalog..."
            aria-label="Search the catalog"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select
            aria-label="Filter by supplier"
            value={provider}
            onChange={(e) =>
              setProvider(e.target.value as DropShipProviderId | "all")
            }
          >
            <option value="all">All suppliers</option>
            {DROPSHIP_PROVIDERS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        {filtered.length === 0 ? (
          <p className="muted">
            No example products match that search. Try a different term
            or supplier.
          </p>
        ) : (
          <div className="grid">
            {filtered.map((product) => {
              const p = getDropShipProvider(product.providerId);
              const marginPct = Math.round(
                ((product.examplePriceCents - product.exampleCostCents) /
                  product.exampleCostCents) *
                  100,
              );
              return (
                <article key={product.id} className="listing">
                  <div className="art" aria-hidden>
                    {product.emoji}
                  </div>
                  <div className="listing-body">
                    <span className="pill">EXAMPLE PRODUCT</span>{" "}
                    <span className="pill">{p.name}</span>
                    <h3>{product.title}</h3>
                    <p className="muted">{product.description}</p>
                    <p className="muted" style={{ fontSize: 13 }}>
                      {product.category} · supplied by {p.name}
                    </p>
                    <div className="listing-bottom">
                      <span className="price">
                        {formatPrice(product.examplePriceCents)}
                      </span>
                      <span className="muted" style={{ fontSize: 13 }}>
                        Example supplier cost{" "}
                        {formatPrice(product.exampleCostCents)} · example
                        margin {marginPct}%
                      </span>
                    </div>
                    <p className="muted" style={{ fontSize: 13 }}>
                      Example price — not a live price. Supplier not
                      connected yet, so this can&apos;t be bought.
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <div style={{ marginTop: 40 }}>
          <div className="intro">
            <div className="eyebrow">Where catalog goods come from</div>
            <h2>Suppliers</h2>
            <p className="muted">
              Each supplier below is a program ONIT plans to join. None
              is connected yet — the status shows where each one stands.
            </p>
          </div>
          <div className="grid">
            {DROPSHIP_PROVIDERS.map((p) => (
              <div key={p.id} className="feature">
                <span className="pill">NOT CONNECTED YET</span>
                <h3>
                  {p.name} — {p.tagline}
                </h3>
                <p>{p.description}</p>
                <p>
                  <strong>Margin:</strong> {p.marginNote}
                </p>
                <p className="muted" style={{ fontSize: 13 }}>
                  {p.applicationNote}
                </p>
                {p.programUrl && (
                  <p style={{ fontSize: 13 }}>
                    <a
                      href={p.programUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        fontWeight: 800,
                        textDecoration: "underline",
                      }}
                    >
                      {p.name} supplier site ↗
                    </a>
                  </p>
                )}
              </div>
            ))}
          </div>
          <p className="muted" style={{ marginTop: 20, fontSize: 13 }}>
            Margin ranges are the plan&apos;s 15–30% target and vary by
            product and supplier. Catalog goods ship from the supplier
            directly to the buyer — ONIT holds no inventory. Amazon
            and Temu are never dropship suppliers here: their retail
            sites prohibit retail dropshipping. They belong to Partner
            Deals as affiliate links only.
          </p>
        </div>
      </div>
    </section>
  );
}
