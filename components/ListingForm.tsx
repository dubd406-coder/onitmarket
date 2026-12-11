"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getBrowserSupabase } from "@/lib/supabase-client";
import {
  auctionWindowError,
  isMissingColumnError,
  MAX_AUCTION_HOURS,
  MAX_AUCTION_MS,
} from "@/lib/auction";
import type { Category, Listing, ListingFormValues, OfferKind } from "@/lib/types";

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
  accepted_offer_types: ["money"],
  listing_kind: "item",
};

/** Auction length choices (Derrick, Dec 11, 2026). Every length is
    free — no upfront auction fee; ONIT only takes a fee when it sells. */
const AUCTION_DURATION_HOURS = [1, 3, 6, 12, 24, 48] as const;

/** Format a Date for a datetime-local input value. */
function toLocalInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** End time for a duration preset: start (or now) + hours. */
function endForDuration(startsAt: string, hours: number): string {
  const start = startsAt ? new Date(startsAt).getTime() : Date.now();
  return toLocalInput(new Date(start + hours * 60 * 60 * 1000));
}

/** Closest duration preset for an existing auction window, if any. */
function closestDuration(existing?: Listing | null): number | null {
  if (!existing?.auction_ends_at) return null;
  const end = new Date(existing.auction_ends_at).getTime();
  const start = existing.auction_starts_at
    ? new Date(existing.auction_starts_at).getTime()
    : new Date(existing.created_at).getTime();
  const hours = (end - start) / (60 * 60 * 1000);
  if (!Number.isFinite(hours) || hours <= 0) return null;
  return AUCTION_DURATION_HOURS.reduce((best, h) =>
    Math.abs(h - hours) < Math.abs(best - hours) ? h : best
  );
}

const OFFER_KIND_OPTIONS: { kind: OfferKind; label: string; hint: string }[] = [
  { kind: "money", label: "💵 Money", hint: "cash bids / buy now" },
  { kind: "item", label: "🔄 Item", hint: "bidders offer something in trade" },
  { kind: "work", label: "🔨 Work", hint: "bidders offer labor or a service" },
];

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
          accepted_offer_types:
            existing.accepted_offer_types &&
            existing.accepted_offer_types.length > 0
              ? existing.accepted_offer_types
              : ["money"],
          listing_kind: existing.listing_kind ?? "item",
        }
      : EMPTY
  );
  // Selected auction length preset. Existing auctions preselect the
  // closest preset but their window is NOT recomputed unless the
  // seller picks a preset or changes the start — untouched windows
  // keep the exemption in onSubmit below.
  const [auctionDuration, setAuctionDuration] = useState<number | null>(
    () => closestDuration(existing) ?? 24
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

  // Latest allowed auction end: start (or now) + 48 hours, formatted
  // for the datetime-local input's max attribute.
  const maxAuctionEnd = (() => {
    const start = values.auction_starts_at
      ? new Date(values.auction_starts_at).getTime()
      : Date.now();
    return toLocalInput(new Date(start + MAX_AUCTION_MS));
  })();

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

    const isJobAuction =
      values.listing_type === "auction" && values.listing_kind === "job";
    const acceptedTypes =
      values.listing_type === "sale" || values.listing_type === "auction"
        ? isJobAuction
          ? (["work"] as OfferKind[])
          : values.accepted_offer_types
        : (["money"] as OfferKind[]);
    if (
      (values.listing_type === "sale" || values.listing_type === "auction") &&
      !isJobAuction &&
      acceptedTypes.length === 0
    ) {
      setError("Pick at least one thing you'll accept — money, an item, or work.");
      setSaving(false);
      return;
    }

    // Auctions run 48 hours max (migration 015 enforces it in the
    // database too). An existing auction whose window is unchanged
    // is left alone — the cap applies to new/changed windows.
    if (values.listing_type === "auction") {
      const startsIso = values.auction_starts_at
        ? new Date(values.auction_starts_at).toISOString()
        : null;
      const endsIso = values.auction_ends_at
        ? new Date(values.auction_ends_at).toISOString()
        : null;
      const unchanged =
        existing?.listing_type === "auction" &&
        (existing.auction_starts_at?.slice(0, 16) ?? "") ===
          values.auction_starts_at &&
        (existing.auction_ends_at?.slice(0, 16) ?? "") ===
          values.auction_ends_at;
      if (!unchanged) {
        const windowError = auctionWindowError(startsIso, endsIso);
        if (windowError) {
          setError(windowError);
          setSaving(false);
          return;
        }
      }
    }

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
      // Multi-type bidding (migration 011). If the migration hasn't
      // run yet these columns don't exist — the save below retries
      // without them and the listing just takes money, like before.
      accepted_offer_types: acceptedTypes,
      listing_kind: isJobAuction ? ("job" as const) : ("item" as const),
      // Relisting an auction that ended below its reserve clears
      // the unsold flag (migration 017; stripped on retry below
      // if the column doesn't exist yet).
      reserve_not_met: false,
    };

    // Save once, with the new columns; if the database doesn't have
    // them yet (migration 011 not run), save again without them.
    const saveListing = async (
      data: typeof payload
    ): Promise<{ listingId?: string; error?: unknown }> => {
      if (existing) {
        const { error } = await supabase
          .from("listings")
          .update(data)
          .eq("id", existing.id);
        if (error) return { error };
        return { listingId: existing.id };
      }
      const { data: row, error } = await supabase
        .from("listings")
        .insert({ ...data, seller_id: user.id })
        .select("id")
        .single();
      if (error) return { error };
      return { listingId: row.id };
    };

    try {
      let listingId = existing?.id;

      let saved = await saveListing(payload);
      if (saved.error && isMissingColumnError(saved.error)) {
        const {
          accepted_offer_types: _a,
          listing_kind: _k,
          reserve_not_met: _r,
          ...legacy
        } = payload;
        saved = await saveListing(legacy as typeof payload);
      }
      if (saved.error) throw saved.error;
      listingId = saved.listingId;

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
          onChange={(e) => {
            const next = e.target.value as ListingFormValues["listing_type"];
            set("listing_type", next);
            // Switching to auction with no end picked yet: apply the
            // selected duration preset so the form is ready to publish.
            if (next === "auction" && !values.auction_ends_at && auctionDuration) {
              set(
                "auction_ends_at",
                endForDuration(values.auction_starts_at, auctionDuration)
              );
            }
          }}
        >
          <option value="sale">Buy Now — fixed price</option>
          <option value="auction">Timed Auction — starting bid</option>
          <option value="trade">Barter &amp; Trade — swap items</option>
          <option value="work">Work for Work — exchange services</option>
        </select>
      </label>

      {!isTradeOrWork && (
        <label>
          {values.listing_type === "auction"
            ? values.listing_kind === "job"
              ? "Your budget (USD, optional) — the most you'll pay for the job"
              : "Starting bid (USD)"
            : "Price (USD)"}
          <input
            type="number"
            min="0"
            step="0.01"
            value={values.price}
            onChange={(e) => set("price", e.target.value)}
            placeholder={
              values.listing_type === "auction" && values.listing_kind === "job"
                ? "Leave blank for no budget"
                : "85.00"
            }
            required={
              values.listing_type === "sale" ||
              (values.listing_type === "auction" && values.listing_kind !== "job")
            }
          />
          {values.listing_type === "sale" && (
            <span
              className="muted"
              style={{ fontSize: 13, fontWeight: 400, display: "block", marginTop: 4 }}
            >
              Enter 0 to give it away for free — free listings show as
              &ldquo;Free&rdquo; and people message you to arrange pickup.
              No payment is taken.
            </span>
          )}
        </label>
      )}

      {(values.listing_type === "sale" || values.listing_type === "auction") &&
        values.listing_kind !== "job" && (
          <div>
            <span style={{ fontWeight: 700, fontSize: 14 }}>
              What will you accept?
            </span>
            <p className="muted" style={{ fontSize: 13, margin: "4px 0 8px" }}>
              Bidders see this on your listing before they bid. Pick all that
              apply — a bid can mix them, like cash plus an item.
            </p>
            <div className="check-row">
              {OFFER_KIND_OPTIONS.map((opt) => {
                const checked = values.accepted_offer_types.includes(opt.kind);
                return (
                  <label key={opt.kind}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        const next = e.target.checked
                          ? [...values.accepted_offer_types, opt.kind]
                          : values.accepted_offer_types.filter(
                              (k) => k !== opt.kind
                            );
                        set("accepted_offer_types", next);
                      }}
                    />
                    {opt.label} — {opt.hint}
                  </label>
                );
              })}
            </div>
          </div>
        )}

      {values.listing_type === "auction" && (
        <>
          <div>
            <span style={{ fontWeight: 700, fontSize: 14 }}>
              What kind of auction is this?
            </span>
            <div className="check-row" style={{ marginTop: 8 }}>
              <label>
                <input
                  type="radio"
                  name="listing-kind"
                  checked={values.listing_kind === "item"}
                  onChange={() => set("listing_kind", "item")}
                />
                Item auction — sell a thing
              </label>
              <label>
                <input
                  type="radio"
                  name="listing-kind"
                  checked={values.listing_kind === "job"}
                  onChange={() => {
                    set("listing_kind", "job");
                    // Jobs live under Services — suggest it when the
                    // seller hasn't picked a category yet.
                    if (!values.category_id) {
                      const services = categories.find(
                        (c) => c.slug === "services"
                      );
                      if (services) set("category_id", services.id);
                    }
                  }}
                />
                Job auction — auction off work that needs doing
              </label>
            </div>
            {values.listing_kind === "job" && (
              <p className="muted" style={{ fontSize: 13, margin: "4px 0 0" }}>
                Describe the job below. Workers bid their price to do it, and
                you pick the worker when the auction ends.
              </p>
            )}
          </div>
          <div>
            <span style={{ fontWeight: 700, fontSize: 14 }}>
              How long should the auction run?
            </span>
            <p className="muted" style={{ fontSize: 13, margin: "4px 0 8px" }}>
              Every length is free — no upfront fee. We only take a fee
              when it sells. Want a fixed price instead? Pick
              &ldquo;Buy Now&rdquo; as the deal type above.
            </p>
            <div className="check-row">
              {AUCTION_DURATION_HOURS.map((hours) => (
                <label key={hours}>
                  <input
                    type="radio"
                    name="auction-duration"
                    checked={auctionDuration === hours}
                    onChange={() => {
                      setAuctionDuration(hours);
                      set(
                        "auction_ends_at",
                        endForDuration(values.auction_starts_at, hours)
                      );
                    }}
                  />
                  {hours} hour{hours === 1 ? "" : "s"} — free
                </label>
              ))}
            </div>
          </div>
          <label>
            Auction starts (optional — leave blank to start now)
            <input
              type="datetime-local"
              value={values.auction_starts_at}
              onChange={(e) => {
                set("auction_starts_at", e.target.value);
                // Duration counts from the start, so moving the start
                // moves the end with it when a preset is selected.
                if (auctionDuration) {
                  set(
                    "auction_ends_at",
                    endForDuration(e.target.value, auctionDuration)
                  );
                }
              }}
            />
          </label>
          <label>
            Auction ends ({MAX_AUCTION_HOURS} hours max)
            <input
              type="datetime-local"
              value={values.auction_ends_at}
              max={maxAuctionEnd}
              onChange={(e) => {
                set("auction_ends_at", e.target.value);
                // A hand-picked end time is no longer a preset.
                setAuctionDuration(null);
              }}
              required
            />
          </label>
          <p className="muted" style={{ fontSize: 13, margin: "4px 0 0" }}>
            No auction drags on forever — {MAX_AUCTION_HOURS} hours maximum,
            from the start time (or from now if you leave the start blank).
          </p>
          {values.listing_kind !== "job" && (
            <p className="muted" style={{ fontSize: 13, margin: "4px 0 0" }}>
              🎯 Want a floor price? After publishing, you can set a reserve
              price on your listing page for a one-time $1.00 fee — if
              bidding ends below it, the item doesn&apos;t sell. Buyers see
              only whether the reserve is met, never the amount. You can
              also accept any bid early instead of waiting for the clock.
            </p>
          )}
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
