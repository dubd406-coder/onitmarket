"use client";

import Link from "next/link";
import { useCart } from "./DeliveryCartProvider";

/** Cart link with the live item count (header). */
export default function DeliveryCartLink() {
  const { count } = useCart();
  return (
    <Link className="btn ghost small" href="/delivery/cart">
      🛒 Cart{count > 0 ? ` (${count})` : ""}
    </Link>
  );
}
