"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  EXAMPLE_DEALS,
  PARTNER_PROVIDERS,
  getProvider,
} from "@/lib/partner-deals";
import type { PartnerId } from "@/lib/partner-deals";
import { formatPrice } from "@/lib/demo-data";

export default function DealsPage() {
  const [provider, setProvider] = useState<PartnerId | "all">("all");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return EXAMPLE_DEALS.filter((d) => {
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
          <div className="eyebrow">Partner Deals</div>
          <h2>Deals from partner stores.</h2>
          <p className="muted">
            Hand-picked finds from Amazon, eBay, AliExpress, Temu, and
            TikTok Shop — all in one place, next to the marketplace.
            When you buy through a partner, ONIT may earn a commission
            at no extra cost to you.{" "}
            <Link
              href="/affiliate-disclosure"
              style={{ fontWeight: 800, textDecoration: "underline" }}
            >
              How Partner Deals work
            </Link>
          </p>
        </div>

        <div className="notice" style={{ marginBottom: 20 }}>
          <strong>Preview — example deals only.</strong> No partner is
          connected yet, so every deal below is an example: the prices
          are examples, not live prices, and nothing here checks out.
          Once Derrick joins each affiliate program, real deals with
          live prices will replace these examples.
        </div>

        <div className="tools">
          <input
            type="search"
            placeholder="Search partner deals..."
            aria-label="Search partner deals"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select
            aria-label="Filter by partner"
            value={provider}
            onChange={(e) =>
              setProvider(e.target.value as PartnerId | "all")
            }
          >
            <option value="all">All partners</option>
            {PARTNER_PROVIDERS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        {filtered.length === 0 ? (
          <p className="muted">
            No example deals match that search. Try a different term or
            partner.
          </p>
        ) : (
          <div className="grid">
            {filtered.map((deal) => {
              const p = getProvider(deal.providerId);
              return (
                <article key={deal.id} className="listing">
                  <div className="art" aria-hidden>
                    {deal.emoji}
                  </div>
                  <div className="listing-body">
                    <span className="pill">EXAMPLE DEAL</span>{" "}
                    <span className="pill">{p.name}</span>
                    <h3>{deal.title}</h3>
                    <p className="muted">{deal.description}</p>
                    <p className="muted" style={{ fontSize: 13 }}>
                      {deal.category} · via {p.name}
                    </p>
                    <div className="listing-bottom">
                      <span className="price">
                        {formatPrice(deal.examplePriceCents)}
                      </span>
                      {deal.exampleOriginalPriceCents !== null && (
                        <span
                          className="muted"
                          style={{ textDecoration: "line-through" }}
                        >
                          {formatPrice(deal.exampleOriginalPriceCents)}
                        </span>
                      )}
                    </div>
                    <p className="muted" style={{ fontSize: 13 }}>
                      Example price — not a live price. Partner not
                      connected yet.
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <div style={{ marginTop: 40 }}>
          <div className="intro">
            <div className="eyebrow">Where deals come from</div>
            <h2>Partner programs</h2>
            <p className="muted">
              Each partner below is a program ONIT plans to join. None
              is connected yet — the status shows where each one stands.
            </p>
          </div>
          <div className="grid">
            {PARTNER_PROVIDERS.map((p) => (
              <div key={p.id} className="feature">
                <span className="pill">NOT CONNECTED YET</span>
                <h3>
                  {p.name} — {p.tagline}
                </h3>
                <p>{p.description}</p>
                <p>
                  <strong>Commission:</strong> {p.commissionNote}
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
                      {p.name} affiliate program ↗
                    </a>
                  </p>
                )}
              </div>
            ))}
          </div>
          <p className="muted" style={{ marginTop: 20, fontSize: 13 }}>
            Commission ranges are best-case estimates from each
            program and vary by category and volume. Partner purchases
            happen on the partner&apos;s own site, under their terms —
            never as an ONIT checkout. See the{" "}
            <Link
              href="/affiliate-disclosure"
              style={{ fontWeight: 800, textDecoration: "underline" }}
            >
              affiliate disclosure
            </Link>{" "}
            and the{" "}
            <Link
              href="/privacy"
              style={{ fontWeight: 800, textDecoration: "underline" }}
            >
              privacy policy
            </Link>
            .
          </p>
        </div>
      </div>
    </section>
  );
}
