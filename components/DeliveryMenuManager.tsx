"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatPrice } from "@/lib/delivery-pricing";
import type { DeliveryMenuItem, DeliveryPartner } from "@/lib/delivery-types";

/** Manage one place's menu: add items, edit prices, toggle availability. */
export default function DeliveryMenuManager({
  partner,
  items,
}: {
  partner: DeliveryPartner;
  items: DeliveryMenuItem[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<DeliveryMenuItem | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  async function call(url: string, init: RequestInit) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(url, init);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Something went wrong.");
        return false;
      }
      return true;
    } catch {
      setError("Something went wrong. Try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function addItem(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    const ok = await call("/api/delivery/menu-items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        partner_id: partner.id,
        name: form.get("name"),
        description: form.get("description"),
        price_cents: Math.round(Number(form.get("price_dollars")) * 100),
        category: form.get("category"),
        is_available: true,
      }),
    });
    if (ok) {
      formEl.reset();
      router.refresh();
    }
  }

  async function saveEdit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing) return;
    const form = new FormData(e.currentTarget);
    const ok = await call("/api/delivery/menu-items", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: editing.id,
        name: form.get("name"),
        description: form.get("description"),
        price_cents: Math.round(Number(form.get("price_dollars")) * 100),
        category: form.get("category"),
        is_available: form.get("is_available") === "on",
      }),
    });
    if (ok) {
      setEditing(null);
      router.refresh();
    }
  }

  async function toggleAvailable(item: DeliveryMenuItem) {
    const ok = await call("/api/delivery/menu-items", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: item.id, is_available: !item.is_available }),
    });
    if (ok) router.refresh();
  }

  async function remove(item: DeliveryMenuItem) {
    // Two-tap inline confirm (no window.confirm — it is unreliable
    // in in-app browsers and easy to dismiss by accident).
    if (confirmRemoveId !== item.id) {
      setConfirmRemoveId(item.id);
      window.setTimeout(() => setConfirmRemoveId(null), 4000);
      return;
    }
    setConfirmRemoveId(null);
    const ok = await call(`/api/delivery/menu-items?id=${item.id}`, {
      method: "DELETE",
    });
    if (ok) router.refresh();
  }

  return (
    <div>
      <div className="card" style={{ marginBottom: 16 }}>
        <h3>Add an item</h3>
        <form className="form" onSubmit={addItem}>
          <label>
            Name
            <input name="name" required placeholder="e.g. Glacier Burger" />
          </label>
          <label>
            Description
            <input name="description" placeholder="What's in it?" />
          </label>
          <label>
            Category (optional)
            <input name="category" placeholder="e.g. Burgers" />
          </label>
          <label>
            Price ($)
            <input
              name="price_dollars"
              type="number"
              min="0"
              step="0.01"
              required
              placeholder="14.99"
            />
          </label>
          <button className="btn" type="submit" disabled={busy}>
            Add item
          </button>
        </form>
      </div>

      {error && <p className="form-error">{error}</p>}

      <div className="card">
        <h3>Menu ({items.length} items)</h3>
        {items.length === 0 ? (
          <p className="muted">No items yet — add your first one above.</p>
        ) : (
          items.map((item) => (
            <div key={item.id}>
              {editing?.id === item.id ? (
                <form className="form" onSubmit={saveEdit} style={{ padding: "14px 0" }}>
                  <label>
                    Name
                    <input name="name" required defaultValue={item.name} />
                  </label>
                  <label>
                    Description
                    <input name="description" defaultValue={item.description ?? ""} />
                  </label>
                  <label>
                    Category
                    <input name="category" defaultValue={item.category ?? ""} />
                  </label>
                  <label>
                    Price ($)
                    <input
                      name="price_dollars"
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      defaultValue={(item.price_cents / 100).toFixed(2)}
                    />
                  </label>
                  <div className="check-row">
                    <label>
                      <input
                        type="checkbox"
                        name="is_available"
                        defaultChecked={item.is_available}
                      />
                      Available to order
                    </label>
                  </div>
                  <div className="row-actions">
                    <button className="btn small" type="submit" disabled={busy}>
                      Save
                    </button>
                    <button
                      className="btn ghost small"
                      type="button"
                      onClick={() => setEditing(null)}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <div className="menu-row">
                  <div>
                    <h4>
                      {item.name}{" "}
                      {!item.is_available && (
                        <span className="pill muted">UNAVAILABLE</span>
                      )}
                    </h4>
                    {item.description && <p>{item.description}</p>}
                    {item.category && <p style={{ fontSize: 12 }}>{item.category}</p>}
                  </div>
                  <div style={{ textAlign: "right", flexShrink: 0 }}>
                    <div className="price" style={{ fontSize: 16 }}>
                      {formatPrice(item.price_cents)}
                    </div>
                    <div className="row-actions" style={{ marginTop: 6, justifyContent: "flex-end" }}>
                      <button
                        className="btn ghost small"
                        type="button"
                        onClick={() => setEditing(item)}
                      >
                        Edit
                      </button>
                      <button
                        className="btn ghost small"
                        type="button"
                        onClick={() => toggleAvailable(item)}
                      >
                        {item.is_available ? "Hide" : "Show"}
                      </button>
                      <button
                        className="btn danger small"
                        type="button"
                        onClick={() => remove(item)}
                      >
                        {confirmRemoveId === item.id
                          ? "Tap again to remove"
                          : "Remove"}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
