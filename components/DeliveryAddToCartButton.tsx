"use client";

import { useState } from "react";
import { useCart } from "./DeliveryCartProvider";
import type { DeliveryMenuItem } from "@/lib/delivery-types";

/** "Add to cart" button for a menu item (place page). */
export default function DeliveryAddToCartButton({ item }: { item: DeliveryMenuItem }) {
  const { addLine } = useCart();
  const [added, setAdded] = useState(false);

  function add() {
    addLine({
      menu_item_id: item.id,
      partner_id: item.partner_id,
      partner_name: item.partner?.name ?? "This place",
      name: item.name,
      price_cents: item.price_cents,
    });
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1200);
  }

  return (
    <button
      className="btn small"
      type="button"
      onClick={add}
      disabled={!item.is_available}
    >
      {added ? "Added ✓" : item.is_available ? "+ Add" : "Unavailable"}
    </button>
  );
}
