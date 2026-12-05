"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getBrowserSupabase } from "@/lib/supabase-client";
import type { Category, Listing, ListingFormValues } from "@/lib/types";

const EMPTY: ListingFormValues = {
  title: "",
  description: "",
  price: "",
  category_id: "",
  listing_type: "sale",
  condition: "",
  location: "",
  delivery_pickup: true,
  delivery_shipping: false,
  trade_wanted: "",
  auction_starts_at: "",
  auction_ends_at: "",
};

export default function ListingForm({
  categories,
  existing,
}: {
  categories: Category[];
  existing?: Listing | null;
}) {
  const router = useRouter();
  const [values, setValues] = useState<ListingFormValues>(
    existing
      ? {
          title: existing.title,
          description: existing.description ?? "",
          price:
            existing.price_cents !== null
              ? String(existing.price_cents / 100)
              : "",
          category_id: existing.category_id ?? "",
          listing_type: existing.listing_type,
          condition: existing.condition ?? "",
          location: existing.location ?? "",
          delivery_pickup: existing.delivery_pickup,
          delivery_shipping: existing.delivery_shipping,
          trade_wanted: existing.trade_wanted ?? "",
          auction_starts_at: existing.auction_starts_at
            ? existing.auction_starts_at.slice(0, 16)
            : "",
          auction_ends_at: existing.auction_ends_at
            ? existing.auction_ends_at.slice(0, 16)
            : "",
        }
      : EMPTY
  );
  const [files, setFiles] = useState<FileList | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [aiDescState, setAiDescState] = useState<
    "idle" | "loading" | "unavailable" | "error"
  >("idle");
  const [aiDescError, setAiDescError] = useState("");

  async function onAiDescription() {
    if (!values.title.trim()) {
      setAiDescError("Add a title first — the AI writes from that.");
      setAiDescState("error");
      return;
    }
    setAiDescState("loading");
    setAiDescError("");
    const selectedCategory = categories.find(
      (c) => c.id === values.category_id
    );
    const res = await fetch("/api/listings/ai-description", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: values.title.trim(),
        category: selectedCategory?.name ?? "",
        condition: values.condition.trim(),
        keywords: values.description.trim() || undefined,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.available && typeof data.description === "string") {
      set("description", data.description);
      setAiDescState("idle");
    } else if (res.ok && data.available === false) {
      setAiDescState("unavailable");
    } else {
      setAiDescError(
        data.error ?? "The AI description didn't come back. Please try again."
      );
      setAiDescState("error");
    }
  }

  function set<K extends keyof ListingFormValues>(key: K, value: ListingFormValues[K]) {
    setValues((v) => ({ ...v, [key]: value }));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const supabase = getBrowserSupabase();
    if (!supabase) {
      setError("Supabase isn't connected yet — see SETUP.md to connect it.");
      return;
    }
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) {
      setError("You need to sign in first.");
      router.push("/auth/sign-in");
      return;
    }
    const user = userData.user;
    setSaving(true);

    const priceCents =
      values.price.trim() === ""
        ? null
        : Math.round(parseFloat(values.price) * 100);

    const payload = {
      title: values.title.trim(),
      description: values.description.trim() || null,
      price_cents: priceCents,
      category_id: values.category_id || null,
      listing_type: values.listing_type,
      condition: values.condition.trim() || null,
      location: values.location.trim() || null,
      delivery_pickup: values.delivery_pickup,
      delivery_shipping: values.delivery_shipping,
      trade_wanted: values.trade_wanted.trim() || null,
      auction_starts_at:
        values.listing_type === "auction" && values.auction_starts_at
          ? new Date(values.auction_starts_at).toISOString()
          : null,
      auction_ends_at:
        values.listing_type === "auction" && values.auction_ends_at
          ? new Date(values.auction_ends_at).toISOString()
          : null,
      status: "active" as const,
    };

    try {
      let listingId = existing?.id;

      if (existing) {
        const { error } = await supabase
          .from("listings")
          .update(payload)
          .eq("id", existing.id);
        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from("listings")
          .insert({ ...payload, seller_id: user.id })
          .select("id")
          .single();
        if (error) throw error;
        listingId = data.id;
      }

      // Upload photos to the listing-photos bucket.
      if (files && files.length > 0 && listingId) {
        const existingPhotos = existing?.photos?.length ?? 0;
        for (let i = 0; i < files.length; i++) {
          const file = files[i];
          const path = `${user.id}/${listingId}/${Date.now()}-${i}-${file.name}`;
          const { error: uploadError } = await supabase.storage
            .from("listing-photos")
            .upload(path, file);
          if (uploadError) throw uploadError;
          const { data: publicUrl } = supabase.storage
            .from("listing-photos")
            .getPublicUrl(path);
          const { error: rowError } = await supabase
            .from("listing_photos")
            .insert({
              listing_id: listingId,
              storage_path: path,
              url: publicUrl.publicUrl,
              position: existingPhotos + i,
            });
          if (rowError) throw rowError;
        }
      }

      router.push(`/listings/${listingId}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the listing.");
      setSaving(false);
    }
  }

  async function onDelete() {
    if (!existing) return;
    if (!window.confirm("Delete this listing? This can't be undone.")) return;
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    const { error } = await supabase
      .from("listings")
      .delete()
      .eq("id", existing.id);
    if (error) {
      setError(error.message);
      return;
    }
    router.push("/dashboard");
    router.refresh();
  }

  const isTradeOrWork =
    values.listing_type === "trade" || values.listing_type === "work";

  return (
    <form className="form" onSubmit={onSubmit}>
      <label>
        Title
        <input
          value={values.title}
          onChange={(e) => set("title", e.target.value)}
          placeholder="Cordless Tool Set"
          required
          maxLength={120}
        />
      </label>

      <label>
        Description
        <textarea
          value={values.description}
          onChange={(e) => set("description", e.target.value)}
          placeholder="What is it, what condition is it in, what's included?"
        />
      </label>
      <div
        style={{
          display: "flex",
          gap: 8,
          alignItems: "center",
          flexWrap: "wrap",
        }}
      >
        <button
          className="btn ghost"
          type="button"
          onClick={onAiDescription}
          disabled={aiDescState === "loading"}
        >
          {aiDescState === "loading"
            ? "Writing…"
            : "Write my description with AI"}
        </button>
        {aiDescState === "unavailable" && (
          <span className="muted" style={{ fontSize: 13 }}>
            AI descriptions aren&apos;t switched on yet — the key hasn&apos;t
            been added.
          </span>
        )}
        {aiDescState === "error" && aiDescError && (
          <span className="form-error" style={{ fontSize: 13 }}>
            {aiDescError}
          </span>
        )}
      </div>

      <label>
        Deal type
        <select
          value={values.listing_type}
          onChange={(e) =>
            set("listing_type", e.target.value as ListingFormValues["listing_type"])
          }
        >
          <option value="sale">Buy Now — fixed price</option>
          <option value="auction">Timed Auction — starting bid</option>
          <option value="trade">Barter &amp; Trade — swap items</option>
          <option value="work">Work for Work — exchange services</option>
        </select>
      </label>

      {!isTradeOrWork && (
        <label>
          {values.listing_type === "auction" ? "Starting bid (USD)" : "Price (USD)"}
          <input
            type="number"
            min="0"
            step="0.01"
            value={values.price}
            onChange={(e) => set("price", e.target.value)}
            placeholder="85.00"
            required={values.listing_type !== "trade"}
          />
        </label>
      )}

      {values.listing_type === "auction" && (
        <>
          <label>
            Auction starts (optional — leave blank to start now)
            <input
              type="datetime-local"
              value={values.auction_starts_at}
              onChange={(e) => set("auction_starts_at", e.target.value)}
            />
          </label>
          <label>
            Auction ends
            <input
              type="datetime-local"
              value={values.auction_ends_at}
              onChange={(e) => set("auction_ends_at", e.target.value)}
              required
            />
          </label>
        </>
      )}

      {values.listing_type === "trade" && (
        <label>
          What are you looking for in trade?
          <input
            value={values.trade_wanted}
            onChange={(e) => set("trade_wanted", e.target.value)}
            placeholder="Tools or help"
          />
        </label>
      )}

      <label>
        Category
        <select
          value={values.category_id}
          onChange={(e) => set("category_id", e.target.value)}
        >
          <option value="">No category</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.emoji} {c.name}
            </option>
          ))}
        </select>
      </label>

      <label>
        Condition
        <input
          value={values.condition}
          onChange={(e) => set("condition", e.target.value)}
          placeholder="Like new, Good, Fair…"
        />
      </label>

      <label>
        Location
        <input
          value={values.location}
          onChange={(e) => set("location", e.target.value)}
          placeholder="Neighborhood, city, or ZIP"
        />
      </label>

      <div className="check-row">
        <label>
          <input
            type="checkbox"
            checked={values.delivery_pickup}
            onChange={(e) => set("delivery_pickup", e.target.checked)}
          />
          Local pickup
        </label>
        <label>
          <input
            type="checkbox"
            checked={values.delivery_shipping}
            onChange={(e) => set("delivery_shipping", e.target.checked)}
          />
          Shipping
        </label>
      </div>

      <label>
        Photos
        <input
          type="file"
          accept="image/*"
          multiple
          onChange={(e) => setFiles(e.target.files)}
        />
      </label>

      {error && <p className="form-error">{error}</p>}

      <div className="row-actions">
        <button className="btn" type="submit" disabled={saving}>
          {saving
            ? "Saving…"
            : existing
              ? "Save changes"
              : "Publish listing"}
        </button>
        {existing && (
          <button className="btn danger" type="button" onClick={onDelete}>
            Delete listing
          </button>
        )}
      </div>
    </form>
  );
}
