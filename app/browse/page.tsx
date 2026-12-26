"use client";

import { useEffect, useMemo, useState } from "react";
import { getBrowserSupabase, isSupabaseConfigured } from "@/lib/supabase-client";
import { DEMO_CATEGORIES, DEMO_LISTINGS, isFreeListing } from "@/lib/demo-data";
import { sortPromotedFirst } from "@/lib/promotions";
import type { Category, Listing } from "@/lib/types";
import ListingCard from "@/components/ListingCard";

export default function BrowsePage() {
  const [listings, setListings] = useState<Listing[]>(isSupabaseConfigured() ? [] : DEMO_LISTINGS);
  const [categories, setCategories] = useState<Category[]>(DEMO_CATEGORIES);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [type, setType] = useState("all");
  const [freeOnly, setFreeOnly] = useState(false);
  const [loading, setLoading] = useState(isSupabaseConfigured());

  // Deep link: /browse?free=1 opens the Free stuff filter (the
  // homepage "Free stuff" section links here).
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("free") === "1") setFreeOnly(true);
  }, []);

  useEffect(() => {
    async function load() {
      const supabase = getBrowserSupabase();
      if (!supabase) {
        setLoading(false);
        return;
      }
      const [{ data: listingRows }, { data: categoryRows }] = await Promise.all([
        supabase
          .from("listings")
          .select("*, category:categories(*), seller:profiles!listings_seller_id_fkey(id, username, display_name, avatar_url, stripe_onboarding_complete), photos:listing_photos(*)")
          .eq("status", "active")
          .order("created_at", { ascending: false }),
        supabase.from("categories").select("*").order("name"),
      ]);
      if (listingRows) setListings(listingRows as unknown as Listing[]);
      if (categoryRows && categoryRows.length > 0)
        setCategories(categoryRows as unknown as Category[]);
      setLoading(false);
    }
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const now = new Date();
    // Filters first, then promoted listings on top — a promotion
    // never overrides the search, category, or type the buyer picked.
    return sortPromotedFirst(
      listings.filter((l) => {
      // Ended auctions are over — don't show them in browse.
      if (
        l.listing_type === "auction" &&
        l.auction_ends_at &&
        new Date(l.auction_ends_at) <= now
      ) {
        return false;
      }
      const matchesText =
        !q ||
        `${l.title} ${l.description ?? ""} ${l.location ?? ""}`
          .toLowerCase()
          .includes(q);
      const matchesCategory = category === "all" || l.category_id === category;
      const matchesType = type === "all" || l.listing_type === type;
      const matchesFree = !freeOnly || isFreeListing(l);
      return matchesText && matchesCategory && matchesType && matchesFree;
      })
    );
  }, [listings, query, category, type, freeOnly]);

  return (
    <section className="section white">
      <div className="wrap">
        <div className="intro">
          <div className="eyebrow">Browse the marketplace</div>
          <h2>Find it. List it. Make an offer.</h2>
          <p className="muted">
            Browse public listings without joining groups. Search items,
            services, auctions, and trades.
          </p>
        </div>

        <div className="tools">
          <input
            type="search"
            placeholder="Search listings..."
            aria-label="Search listings"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="all">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.emoji} {c.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by deal type"
            value={type}
            onChange={(e) => setType(e.target.value)}
          >
            <option value="all">All deal types</option>
            <option value="sale">Buy Now</option>
            <option value="auction">Timed auctions</option>
            <option value="trade">Barter and trade</option>
            <option value="work">Work and services</option>
          </select>
          <label
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              fontWeight: 700,
              fontSize: 14,
              whiteSpace: "nowrap",
            }}
          >
            <input
              type="checkbox"
              checked={freeOnly}
              onChange={(e) => setFreeOnly(e.target.checked)}
            />
            🎁 Free stuff only
          </label>
        </div>

        {loading ? (
          <p className="muted">Loading listings…</p>
        ) : filtered.length === 0 ? (
          <p className="muted empty">
            {freeOnly
              ? "No free stuff right now — check back soon, or list something for free."
              : "No listings match your search."}
          </p>
        ) : (
          <div className="grid">
            {filtered.map((listing) => (
              <ListingCard key={listing.id} listing={listing} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
