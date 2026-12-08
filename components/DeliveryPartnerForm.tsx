"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PARTNER_CATEGORIES } from "@/lib/delivery-types";

/**
 * DeliveryPartner onboarding form — create your place (or edit it, when
 * `existing` is passed). POSTs to /api/delivery/partner.
 */
export default function DeliveryPartnerForm({
  existing,
}: {
  existing?: {
    id: string;
    name: string;
    category: string;
    description: string | null;
    address: string | null;
    city: string | null;
    hours: string | null;
    delivery_radius_miles: number | null;
    is_active: boolean;
    no_own_delivery: boolean;
  } | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const form = new FormData(e.currentTarget);
    const res = await fetch("/api/delivery/partner", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: existing?.id ?? undefined,
        name: form.get("name"),
        category: form.get("category"),
        description: form.get("description"),
        address: form.get("address"),
        city: form.get("city"),
        hours: form.get("hours"),
        delivery_radius_miles: form.get("delivery_radius_miles"),
        is_active: form.get("is_active") === "on",
        no_own_delivery: form.get("no_own_delivery") === "on",
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Couldn't save your place.");
      setBusy(false);
      return;
    }
    router.push("/delivery/partner/menu");
    router.refresh();
  }

  return (
    <form className="form" onSubmit={submit}>
      <label>
        Place name
        <input name="name" required defaultValue={existing?.name ?? ""} placeholder="e.g. Glacier View Diner" />
      </label>
      <label>
        Category
        <select name="category" defaultValue={existing?.category ?? "restaurants"}>
          {PARTNER_CATEGORIES.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Description
        <textarea
          name="description"
          defaultValue={existing?.description ?? ""}
          placeholder="What do you serve or sell?"
        />
      </label>
      <label>
        Street address
        <input name="address" defaultValue={existing?.address ?? ""} placeholder="123 Main St" />
      </label>
      <label>
        City
        <input name="city" defaultValue={existing?.city ?? "Columbia Falls, MT"} />
      </label>
      <label>
        Hours
        <input name="hours" defaultValue={existing?.hours ?? ""} placeholder="e.g. 6:00 AM – 9:00 PM" />
      </label>
      <label>
        Delivery radius (miles)
        <input
          name="delivery_radius_miles"
          type="number"
          min={1}
          max={30}
          defaultValue={existing?.delivery_radius_miles ?? 8}
        />
      </label>
      <div className="check-row">
        <label>
          <input type="checkbox" name="is_active" defaultChecked={existing?.is_active ?? true} />
          Open for orders
        </label>
      </div>
      <div className="card" style={{ background: "#fffbeb", borderColor: "#fde68a" }}>
        <label style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
          <input
            type="checkbox"
            name="no_own_delivery"
            required
            defaultChecked={existing?.no_own_delivery ?? false}
            style={{ marginTop: 4 }}
          />
          <span>
            <strong>I confirm this place does NOT offer its own delivery.</strong>
            <br />
            <span style={{ fontWeight: 400 }}>
              OnIt Express is only for local places that don&apos;t deliver
              on their own — that&apos;s the whole point. If you already
              deliver, this isn&apos;t the right program.
            </span>
          </span>
        </label>
      </div>
      {error && <p className="form-error">{error}</p>}
      <button className="btn" type="submit" disabled={busy}>
        {busy ? "Saving…" : existing ? "Save changes" : "List my place"}
      </button>
    </form>
  );
}
